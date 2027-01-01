import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import {
  existsSync,
  lstatSync,
  mkdirSync,
  readFileSync,
  readdirSync,
  realpathSync,
  writeFileSync,
} from "node:fs";
import { createRequire } from "node:module";
import { dirname, join } from "node:path";
import { crc32, inflateSync } from "node:zlib";

const digest = (bytes) => ({
  bytes: bytes.length,
  sha256: createHash("sha256").update(bytes).digest("hex"),
});
const command = (name, ...args) =>
  execFileSync(name, args, { encoding: "utf8" }).trim();
const json = (data) => Buffer.from(JSON.stringify(data, null, 2) + "\n");

// Only single-frame Chromium PNGs. Reject text, Exif, profiles and trailing data.
function checkPng(buf, width, height) {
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
      assert.equal(buf.readUInt32BE(i + 8), width);
      assert.equal(buf.readUInt32BE(i + 12), height);
      const [depth, color, compression, filter, interlace] = buf.subarray(
        i + 16,
        end,
      );
      assert.deepEqual([depth, compression, filter, interlace], [8, 0, 0, 0]);
      assert(color === 2 || color === 6);
      stride = 1 + width * (color === 2 ? 3 : 4);
    } else if (type === "IDAT") {
      assert(n > 0 && parts.length < 4096);
      parts.push(buf.subarray(i + 8, end));
    } else if (type === "IEND") {
      assert(parts.length && n === 0 && end + 4 === buf.length);
      const compressed = Buffer.concat(parts);
      const expected = height * stride;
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

const roles = [
  "app",
  "large",
  "empty",
  "error",
  "dialog",
  "tree",
  "density",
  "doc",
  "doc-large",
];
const limit = 127 * 1024 ** 2; // Reserve 1 MiB for the ZIP envelope.
const product = "462a70d0274c7b2f5a456dee80c420ad99625915";
const readJson = (path) => JSON.parse(readFileSync(path, "utf8"));
const run = (cwd, file, ...args) =>
  execFileSync(file, args, { cwd, stdio: "inherit" });

function verifyFiles(tar, pkg, info) {
  // Both archives are checked against the accepted manifests before invoking tar.
  const names = command("tar", "-tzf", tar).split("\n");
  assert.equal(names.length, info.files);
  assert.equal(new Set(names).size, names.length);
  for (const name of names) {
    assert(name.startsWith("package/") && !name.includes(".."));
    const path = join(pkg, name.slice(8));
    assert.equal(realpathSync(path), path);
    assert.equal(
      digest(readFileSync(path)).sha256,
      digest(execFileSync("tar", ["-xOzf", tar, name])).sha256,
      name,
    );
  }
}

async function build(root, site) {
  const { rehearse, checkArchive } = await import(
    join(site, "tools/release/rehearse.mjs")
  );
  const cli = readJson("contract/releases/create-zudo-webui/0.1.0.json");
  const ui = readJson("contract/releases/zudo-webui/0.1.0.json");
  assert.deepEqual(cli.webui, { version: ui.version, integrity: ui.integrity });
  const cliBytes = rehearse(cli.slug, cli.version);
  checkArchive(cliBytes, cli);
  const tar = join(root, "cli.tgz");
  writeFileSync(tar, cliBytes, { flag: "wx" });
  const runner = join(root, "runner"),
    app = join(root, "sample app");
  mkdirSync(runner);
  writeFileSync(join(runner, "package.json"), '{"private":true}\n', {
    flag: "wx",
  });
  run(runner, "pnpm", "add", "--ignore-scripts", tar);
  verifyFiles(tar, realpathSync(join(runner, "node_modules", cli.name)), cli);
  run(root, join(runner, "node_modules/.bin/create-zudo-webui"), "sample app");
  assert.deepEqual(readJson(join(app, "package.json")).dependencies, {
    [ui.name]: ui.version,
    "@takazudo/zfb": "10.2.0",
    "@takazudo/zfb-runtime": "10.2.0",
  });
  assert.equal(
    command("pnpm", "--dir", app, "config", "get", "registry"),
    "https://registry.npmjs.org/",
  );
  run(app, "pnpm", "install");
  const lock = readFileSync(join(app, "pnpm-lock.yaml"), "utf8");
  assert(lock.includes(ui.integrity));
  assert.doesNotMatch(
    lock,
    /(?:^|[^a-zA-Z])(?:file|link|workspace):|zudo-doc|zudo-sg|zdtp/,
  );
  const installed = realpathSync(join(app, "node_modules", ui.name));
  assert(installed.startsWith(join(app, "node_modules") + "/"));
  const url =
    "https://registry.npmjs.org/@takazudo/zudo-webui/-/zudo-webui-0.1.0.tgz";
  const response = await fetch(url, {
    redirect: "error",
    signal: AbortSignal.timeout(30000),
  });
  assert.equal(response.status, 200);
  const raw = Buffer.from(await response.arrayBuffer());
  checkArchive(raw, ui);
  const archive = join(root, "ui.tgz");
  writeFileSync(archive, raw, { flag: "wx" });
  verifyFiles(archive, installed, ui);
  run(app, "pnpm", "check");
  run(app, "pnpm", "build");
  const css = join(installed, "dist/style.css");
  assert.deepEqual(
    digest(readFileSync(css)),
    digest(readFileSync("dist/zudo-ui.css")),
  );
  return {
    app,
    css,
    packages: { cli: digest(cliBytes), ui: digest(raw), lock: digest(lock) },
  };
}

function seal(root, site, metadata) {
  const dir = join(site, "test-results/packages");
  assert.equal(realpathSync(dir), dir);
  const read = (name, cap) => {
    const path = join(dir, name),
      st = lstatSync(path);
    assert(st.isFile() && st.nlink === 1 && st.size > 0 && st.size <= cap);
    const bytes = readFileSync(path);
    assert.equal(bytes.length, st.size);
    return bytes;
  };
  const raw = read("metrics.json", 1024 ** 2);
  const data = JSON.parse(raw);
  assert.equal(data.browser, metadata.browser);
  const proof = join(root, "proof");
  mkdirSync(proof);
  const files = {},
    conditions = {};
  let total = 0;
  for (const [width, height] of [
    [1440, 900],
    [390, 844],
  ])
    for (const theme of ["light", "dark"]) {
      const id = width + "-" + theme,
        rows = data[id],
        ref = data[id + "-reference"];
      assert.equal(rows.length, 12);
      assert.equal(ref.scaling.length, 6);
      // The first PNG uses system theme. Measurements follow explicit theme selection.
      const samples = [];
      for (const size of [16, 20, 24])
        for (const value of ["standard", "compact"])
          for (const scale of [1, 1.5]) {
            const group = rows.filter(
              (r) => r.size === size && r.value === value && r.scale === scale,
            );
            assert.equal(group.length, 1);
            const {
              font,
              leading,
              paragraph,
              height: button,
              input,
              mark,
              end,
              overflow,
              gap,
              lines,
            } = group[0];
            assert.equal(group[0].width, width);
            assert(Array.isArray(mark) && mark.length === 2);
            assert(
              [
                font,
                leading,
                paragraph,
                button,
                input,
                ...mark,
                end,
                overflow,
                gap,
                lines,
              ].every(Number.isFinite),
            );
            assert.equal(overflow, 0);
            assert.equal(end, 0);
            samples.push({
              size,
              value,
              scale,
              font,
              leading,
              paragraph,
              button,
              input,
              mark,
              end,
              overflow,
              gap,
              lines,
            });
          }
      const [tw, th] = ref.tree,
        [dw, dh] = ref.density;
      const { size: save, width: svgWidth, height: svgHeight } = ref.doc;
      assert(
        [tw, th, dw, dh, save, svgWidth, svgHeight].every(
          (n) => Number.isFinite(n) && n > 0,
        ),
      );
      conditions[id] = {
        width,
        height,
        dpr: 1,
        touch: width === 390,
        samples,
        tree: [tw, th],
        density: [dw, dh],
        doc: { save, svgWidth, svgHeight },
      };
      for (const role of roles) {
        const name = id + "-" + role + ".png";
        const png = read(name, limit - total);
        checkPng(png, width, height);
        total += png.length;
        files[name] = digest(png);
        writeFileSync(join(proof, name), png, { flag: "wx" });
      }
    }
  const metrics = json({
    ...metadata,
    sourceMetrics: digest(raw),
    conditions,
    files,
  });
  assert(total + metrics.length <= limit);
  writeFileSync(join(proof, "metrics.json"), metrics, { flag: "wx" });
  const expected = [...Object.keys(files), "metrics.json"].sort();
  assert.equal(expected.length, 37);
  for (const path of [dir, proof])
    assert.deepEqual(readdirSync(path).sort(), expected);
  console.log("metrics.json", digest(metrics));
}

async function main() {
  const env = process.env;
  assert.equal(env.GITHUB_ACTIONS, "true");
  assert.equal(env.GITHUB_RUN_ATTEMPT, "1");
  assert.match(env.GITHUB_RUN_ID, /^\d+$/);
  assert.equal(
    env.GITHUB_SHA,
    command("git", "-C", env.GITHUB_WORKSPACE, "rev-parse", "HEAD"),
  );
  assert.equal(command("git", "rev-parse", "HEAD"), product);
  assert.deepEqual(process.argv.slice(2), ["--reference"]);
  assert(!env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH);
  const root = join(env.RUNNER_TEMP, "cli39"),
    site = join(root, "site");
  assert.equal(process.cwd(), site);
  assert(!existsSync("test-results/packages"));
  const load = createRequire(join(site, "package.json"));
  const test = createRequire(load.resolve("@playwright/test/package.json"));
  const pw = createRequire(test.resolve("playwright/package.json"));
  const core = dirname(pw.resolve("playwright-core/package.json"));
  const shell = readJson(join(core, "browsers.json")).browsers.find(
    (b) => b.name === "chromium-headless-shell",
  );
  const { app, css, packages } = await build(root, site);
  const { pinnedNpm } = await import(join(site, "tools/release/runtime.mjs"));
  const { verifyBrowser } = await import(
    join(site, "scripts/test-packages-browser.mjs")
  );
  await verifyBrowser(join(app, "dist"), css, join(site, "dist"));
  seal(root, site, {
    product,
    tree: command("git", "rev-parse", "HEAD^{tree}"),
    source: command("git", "rev-parse", "HEAD~2"),
    candidate: env.GITHUB_SHA,
    run: env.GITHUB_RUN_ID,
    attempt: 1,
    packages,
    appAssets: Object.fromEntries(
      ["js", "css"].map((extension) => {
        const assets = join(app, "dist/assets");
        const names = readdirSync(assets).filter((name) =>
          name.endsWith("." + extension),
        );
        assert(names.length > 0);
        return [
          extension,
          names.sort().map((name) => digest(readFileSync(join(assets, name)))),
        ];
      }),
    ),
    node: process.version,
    npm: pinnedNpm().evidence.npm,
    pnpm: command("pnpm", "-v"),
    playwright: load("@playwright/test/package.json").version,
    revision: shell.revision,
    browser: shell.browserVersion,
  });
}

if (import.meta.main) await main();
