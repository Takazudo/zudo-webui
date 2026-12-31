import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { once } from "node:events";
import {
  lstatSync,
  mkdirSync,
  readFileSync,
  readdirSync,
  realpathSync,
  writeFileSync,
} from "node:fs";
import { createServer } from "node:http";
import { createRequire } from "node:module";
import { dirname, extname, join, resolve, sep } from "node:path";
import { crc32, inflateSync } from "node:zlib";

const conditions = [
  ["dark", 100, "390-dark-doc.png"],
  ["dark", 150, "390-dark-doc-large.png"],
  ["light", 150, "390-light-doc-large.png"],
];
const builds = [
  [
    "prior",
    "HEAD~3",
    4985,
    "d2fbea414e15d6957416d24d0b8823ae513cd7b23cafc730e77df5fac417532e",
  ],
  [
    "current",
    "HEAD~1",
    5013,
    "ed218de400d10b8107a9312a953a70202b3c39d7a590b768a27834a35c8b25e7",
  ],
];
const digest = (bytes) => ({
  bytes: bytes.length,
  sha256: createHash("sha256").update(bytes).digest("hex"),
});
const command = (name, ...args) =>
  execFileSync(name, args, { encoding: "utf8" }).trim();
const revision = (rev) => ({
  commit: command("git", "rev-parse", rev),
  tree: command("git", "rev-parse", rev + "^{tree}"),
});
const json = (data) => Buffer.from(JSON.stringify(data, null, 2) + "\n");

// Only single-frame Chromium PNGs. Reject text, Exif, profiles and trailing data.
function checkPng(buf) {
  assert.equal(buf.subarray(0, 8).toString("hex"), "89504e470d0a1a0a");
  const parts = [];
  let stride;
  assert(buf.length <= 127 * 1024 ** 2);
  for (let i = 8; i < buf.length;) {
    const n = buf.readUInt32BE(i);
    const type = buf.toString("latin1", i + 4, i + 8);
    const end = i + 8 + n;
    assert.equal(crc32(buf.subarray(i + 4, end)), buf.readUInt32BE(end));
    if (i === 8) {
      assert.equal(type, "IHDR");
      assert.equal(n, 13);
      assert.equal(buf.readUInt32BE(i + 8), 390);
      assert.equal(buf.readUInt32BE(i + 12), 844);
      const [depth, color, compression, filter, interlace] = buf.subarray(
        i + 16,
        end,
      );
      assert.deepEqual([depth, compression, filter, interlace], [8, 0, 0, 0]);
      assert(color === 2 || color === 6);
      stride = 1 + 390 * (color === 2 ? 3 : 4);
    } else if (type === "IDAT") {
      assert(n > 0);
      parts.push(buf.subarray(i + 8, end));
    } else if (type === "IEND") {
      assert(parts.length && n === 0 && end + 4 === buf.length);
      const compressed = Buffer.concat(parts);
      const expected = 844 * stride;
      const { buffer, engine } = inflateSync(compressed, {
        info: true,
        maxOutputLength: expected,
      });
      assert.equal(engine.bytesWritten, compressed.length);
      assert.equal(buffer.length, expected);
      for (let offset = 0; offset < expected; offset += stride) {
        assert(buffer[offset] <= 4, "Invalid PNG row filter");
      }
      return;
    } else {
      assert.equal(parts.length, 0);
      const sizes = new Map([
        ["sRGB", 1],
        ["pHYs", 9],
        ["gAMA", 4],
        ["cHRM", 32],
      ]);
      assert.equal(n, sizes.get(type));
    }
    i = end + 4;
  }
  assert.fail("Incomplete PNG");
}

async function serve(dir) {
  const server = createServer((req, res) => {
    try {
      const path = decodeURIComponent(
        new URL(req.url, "http://localhost").pathname,
      );
      const file = resolve(
        dir,
        "." + path + (!extname(path) ? "/index.html" : ""),
      );
      if (!realpathSync(file).startsWith(dir + sep))
        throw Error("Outside dist");
      const type = {
        ".html": "text/html; charset=utf-8",
        ".js": "text/javascript",
        ".css": "text/css",
        ".svg": "image/svg+xml",
        ".woff2": "font/woff2",
        ".json": "application/json",
      }[extname(file)];
      const data = readFileSync(file);
      res
        .writeHead(200, { "Content-Type": type ?? "application/octet-stream" })
        .end(data);
    } catch {
      res.writeHead(404).end();
    }
  }).listen(0, "127.0.0.1");
  await once(server, "listening");
  return { server, url: "http://127.0.0.1:" + server.address().port };
}

// Mirror the Doc segment of reference() without emitting other captures.
async function capture(browser, expect, url, theme, images, metrics) {
  const page = await browser.newPage({
    viewport: { width: 390, height: 844 },
    deviceScaleFactor: 1,
    hasTouch: true,
    colorScheme: theme,
    locale: "ja",
    reducedMotion: "reduce",
    serviceWorkers: "block",
  });
  await page.route("**/*", (route) =>
    new URL(route.request().url()).origin === url
      ? route.continue()
      : route.abort(),
  );
  await page.goto(url + "/examples/doc/");
  await expect(page.locator("main[data-ready=true]")).toBeVisible();
  await page.getByRole("button", { name: "プレビュー", exact: true }).click();
  const article = page.locator(".ex-preview article:visible");
  await expect(article).toContainText("鍵盤に触れて");
  await page.evaluate(() => document.fonts.ready);
  let initial;
  for (const scale of [100, 150]) {
    if (scale === 150)
      await page.locator(".ex-bar select").nth(1).selectOption("150");
    await expect(article).toHaveCSS(
      "font-size",
      scale === 150 ? "25.5px" : "17px",
    );
    const row = await article.evaluate(async (el) => {
      await document.fonts.ready;
      const frame = el.closest(".ex-frame");
      const save = frame.querySelector("[data-symbol=save]").closest("button");
      const svg = frame.querySelector(".zui-envelope svg");
      const box = (node) => {
        const { x, y, width, height } = node.getBoundingClientRect();
        return { x, y, width, height };
      };
      const style = getComputedStyle(el);
      return {
        viewport: [innerWidth, innerHeight, devicePixelRatio],
        coarse: matchMedia("(pointer: coarse)").matches,
        dark: matchMedia("(prefers-color-scheme: dark)").matches,
        root: getComputedStyle(document.documentElement).fontSize,
        density: frame.dataset.density,
        scale: Number(frame.dataset.prose),
        paper: getComputedStyle(frame).backgroundColor,
        font: style.fontSize,
        leading: style.lineHeight,
        color: style.color,
        fontsReady: document.fonts.status === "loaded",
        text: el.textContent,
        article: box(el),
        save: box(save),
        diagram: box(svg),
        paths: JSON.stringify([
          svg.getAttribute("viewBox"),
          ...Array.from(svg.querySelectorAll("path"), (p) =>
            p.getAttribute("d"),
          ),
        ]),
        overflow: document.documentElement.scrollWidth - innerWidth,
      };
    });
    row.text = digest(Buffer.from(row.text));
    row.paths = digest(Buffer.from(row.paths));
    assert.deepEqual(row.viewport, [390, 844, 1]);
    assert(row.coarse && row.fontsReady && row.dark === (theme === "dark"));
    assert.equal(
      row.paper,
      theme === "dark" ? "rgb(38, 37, 36)" : "rgb(246, 245, 242)",
    );
    assert.equal(row.root, "16px");
    assert.equal(row.density, "compact");
    assert.equal(row.scale, scale);
    assert.equal(row.save.height, 44);
    const geometry = [
      row.paths,
      row.diagram.width,
      row.diagram.height,
      row.text,
    ];
    initial ??= geometry;
    assert.deepEqual(geometry, initial);
    const target = conditions.find(
      ([mode, size]) => mode === theme && size === scale,
    );
    if (!target) continue;
    const png = await page.screenshot({ animations: "disabled" });
    checkPng(png);
    images.set(target[2], png);
    metrics[target[2]] = row;
  }
  await page.close();
}

async function compare(dir, cliBytes, cliSha, images, metrics) {
  const file = (name) => digest(readFileSync(join(dir, name)));
  const ui = file("takazudo-zudo-webui-0.1.0.tgz");
  const cli = file("takazudo-create-zudo-webui-0.1.0.tgz");
  assert.deepEqual(ui, {
    bytes: 16609,
    sha256: "730925c2527160883d003049344d40d6adb43384c217b0feb7df8ea0a947a5b9",
  });
  assert.deepEqual(cli, { bytes: cliBytes, sha256: cliSha });
  // Use one Playwright installation for both sites. Two copies in one
  // Node process would also register the test runner twice.
  const current = join(dirname(dir), "HEAD~1");
  const lock = file("pnpm-lock.yaml");
  assert.deepEqual(lock, digest(readFileSync(join(current, "pnpm-lock.yaml"))));
  const load = createRequire(join(current, "package.json"));
  const { chromium, expect } = load("@playwright/test");
  const playwright = load("@playwright/test/package.json").version;
  assert.equal(playwright, "1.66.1");
  const test = createRequire(load.resolve("@playwright/test/package.json"));
  const pw = createRequire(test.resolve("playwright/package.json"));
  const core = dirname(pw.resolve("playwright-core/package.json"));
  const shell = JSON.parse(
    readFileSync(join(core, "browsers.json")),
  ).browsers.find((entry) => entry.name === "chromium-headless-shell");
  assert.equal(shell.revision, "1260");
  const browser = await chromium.launch();
  try {
    const version = browser.version();
    assert.equal(version, "161.0.8219.4");
    const { server, url } = await serve(join(dir, "dist"));
    try {
      for (const theme of ["light", "dark"]) {
        await capture(browser, expect, url, theme, images, metrics);
      }
    } finally {
      server.close();
    }
    return {
      ui,
      cli,
      lock,
      site: file("site.tar"),
      playwright,
      version,
      revision: shell.revision,
    };
  } finally {
    await browser.close();
  }
}

function seal(output, files, manifest) {
  const expected = ["metrics.json"];
  for (const [label] of builds) {
    for (const [, , name] of conditions) expected.push(join(label, name));
  }
  assert.deepEqual([...files.keys()].sort(), expected.sort());
  for (const key of expected) {
    if (key.endsWith(".png")) checkPng(files.get(key));
  }
  manifest.files = Object.fromEntries(
    [...files].map(([key, value]) => [key, digest(value)]),
  );
  files.set("manifest.json", json(manifest));
  // Reserve 1 MiB for the eight stored ZIP records and directory overhead.
  assert(
    [...files.values()].reduce((n, value) => n + value.length, 0) <=
      127 * 1024 ** 2,
  );
  mkdirSync(output);
  for (const [label] of builds) mkdirSync(join(output, label));
  for (const [key, value] of files) {
    const path = join(output, key);
    writeFileSync(path, value, { flag: "wx" });
    assert(lstatSync(path).isFile());
    assert.deepEqual(readFileSync(path), value);
  }
  assert.deepEqual(
    readdirSync(output, { recursive: true }).sort(),
    ["prior", "current", ...files.keys()].sort(),
  );
  console.log("manifest.json", digest(files.get("manifest.json")));
}

async function main() {
  const { env } = process;
  assert.equal(env.GITHUB_ACTIONS, "true");
  assert.equal(env.GITHUB_RUN_ATTEMPT, "1");
  assert.equal(env.GITHUB_SHA, revision("HEAD").commit);
  assert(!env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH);
  const root = join(env.RUNNER_TEMP, "doc31");
  const manifest = {
    repository: "Takazudo/zudo-webui",
    route: "/examples/doc/",
    candidate: revision("HEAD"),
    base: revision("HEAD~4"),
    node: process.version,
    npm: command("npm", "-v"),
    pnpm: command("pnpm", "-v"),
    mise: "2026.12.20",
    runner: {},
    builds: {},
  };
  for (const key of [
    "RUNNER_OS",
    "RUNNER_ARCH",
    "ImageOS",
    "ImageVersion",
    "GITHUB_RUN_ID",
    "GITHUB_RUN_ATTEMPT",
  ]) {
    assert.match(env[key], /^[A-Za-z0-9._-]{1,64}$/);
    manifest.runner[key] = env[key];
  }
  const files = new Map();
  const metrics = {};
  for (const [label, rev, bytes, sha] of builds) {
    const images = new Map();
    metrics[label] = {};
    manifest.builds[label] = {
      ...revision(rev),
      ...(await compare(join(root, rev), bytes, sha, images, metrics[label])),
    };
    for (const [name, png] of images) files.set(join(label, name), png);
  }
  manifest.pairs = conditions.map(([theme, scale, name]) => {
    assert.deepEqual(metrics.prior[name].text, metrics.current[name].text);
    return {
      name,
      theme,
      scale,
      identical: files
        .get(join("prior", name))
        .equals(files.get(join("current", name))),
    };
  });
  files.set("metrics.json", json(metrics));
  seal(join(root, "proof"), files, manifest);
}

await main();
