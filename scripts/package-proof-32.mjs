import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import {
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
const revision = (rev) => ({
  commit: command("git", "rev-parse", rev),
  tree: command("git", "rev-parse", rev + "^{tree}"),
});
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

const viewports = [
  [1440, 900],
  [390, 844],
];
const roles = ["app", "tree", "density", "doc"];
const limit = 127 * 1024 ** 2; // Reserve 1 MiB for ZIP overhead.
const tars = [
  [
    "@takazudo/zudo-webui",
    22,
    16609,
    "730925c2527160883d003049344d40d6adb43384c217b0feb7df8ea0a947a5b9",
  ],
  [
    "@takazudo/create-zudo-webui",
    11,
    5013,
    "ed218de400d10b8107a9312a953a70202b3c39d7a590b768a27834a35c8b25e7",
  ],
];

function packages(log) {
  const lines = log.split(/\r?\n/);
  assert(lines.includes("Package checks passed"));
  return tars.map(([name, count, bytes, sha256]) => {
    const matching = lines.filter(
      (line) => line.startsWith(name + " ") && line.includes(" files "),
    );
    assert.deepEqual(matching, [
      [name, count, "files", bytes, "bytes", sha256].join(" "),
    ]);
    return { name, bytes, sha256 };
  });
}

// The standard app measurements are taken in the existing scaling loop
// after theme selection. They are not DOM samples taken inside screenshot().
function baseline(data, id, width) {
  const touch = width === 390;
  const rows = data[id];
  assert.equal(rows.length, 12);
  const ordinary = rows.filter(
    (row) => row.size === 16 && row.value === "standard" && row.scale === 1,
  );
  assert.equal(ordinary.length, 1);
  const {
    font,
    leading,
    paragraph,
    height,
    input,
    mark,
    end,
    overflow,
    gap,
    lines,
  } = ordinary[0];
  assert.equal(ordinary[0].width, width);
  assert.deepEqual(
    [font, paragraph, height, input, end, overflow, gap],
    [17, 17, touch ? 44 : 36, touch ? 44 : 36, 0, 0, 12],
  );
  assert(Number.isFinite(leading) && Math.abs(leading - 30.6) < 0.01);
  assert(Number.isSafeInteger(lines) && lines > 0);
  const ref = data[id + "-reference"];
  assert.equal(ref.scaling.length, 6);
  const { size, width: svgWidth, height: svgHeight } = ref.doc;
  assert.equal(size, touch ? 44 : 28);
  assert([svgWidth, svgHeight].every((n) => Number.isFinite(n) && n > 0));
  function dimensions(tuple, length, expectedHeight) {
    assert(Array.isArray(tuple) && tuple.length === length);
    const [w, h] = tuple;
    assert(Number.isFinite(w) && w > 0);
    assert.equal(h, expectedHeight);
    if (length === 3) assert.match(tuple[2], /^\d+(?:\.\d+)?px$/);
    return tuple;
  }
  return {
    appStandard: {
      font,
      leading,
      paragraph,
      height,
      input,
      mark: dimensions(mark, 2, touch ? 44 : 24),
      end,
      overflow,
      gap,
      lines,
    },
    tree: dimensions(ref.tree, 3, touch ? 44 : 24),
    density: dimensions(ref.density, 3, touch ? 44 : 28),
    docCompact: { save: size, svgWidth, svgHeight },
  };
}

function seal(root, metadata) {
  const source = join(root, "site/test-results/packages");
  assert.equal(realpathSync(source), source);
  let total = 0;
  function read(name, max) {
    const path = join(source, name);
    const stat = lstatSync(path);
    assert(
      stat.isFile() && stat.nlink === 1 && stat.size > 0 && stat.size <= max,
    );
    const bytes = readFileSync(path);
    assert.equal(bytes.length, stat.size);
    return bytes;
  }
  const raw = read("metrics.json", 1024 ** 2);
  const data = JSON.parse(raw);
  assert.equal(data.browser, "161.0.8219.4");
  const files = new Map();
  const conditions = {};
  for (const [width, height] of viewports) {
    for (const theme of ["light", "dark"]) {
      const id = width + "-" + theme;
      conditions[id] = {
        width,
        height,
        theme,
        dpr: 1,
        touch: width === 390,
        ...baseline(data, id, width),
      };
      for (const role of roles) {
        const name = id + "-" + role + ".png";
        const png = read(name, limit - total);
        checkPng(png, width, height);
        total += png.length;
        files.set(name, png);
      }
    }
  }
  assert.equal(files.size, 16);
  // Do not forward raw logs, SVG path strings, enlarged or interaction states.
  const metrics = json({
    ...metadata,
    browser: data.browser,
    sourceMetrics: digest(raw),
    conditions,
    files: Object.fromEntries(
      [...files].map(([name, buf]) => [name, digest(buf)]),
    ),
  });
  assert(total + metrics.length <= limit);
  files.set("metrics.json", metrics);
  const output = join(root, "proof");
  mkdirSync(output);
  for (const [name, buf] of files) {
    const path = join(output, name);
    writeFileSync(path, buf, { flag: "wx" });
    assert(lstatSync(path).isFile());
    assert.deepEqual(readFileSync(path), buf);
  }
  assert.deepEqual(readdirSync(output).sort(), [...files.keys()].sort());
  console.log("metrics.json", digest(metrics));
}

function main() {
  const { env } = process;
  assert.equal(env.GITHUB_ACTIONS, "true");
  assert.equal(env.GITHUB_RUN_ATTEMPT, "1");
  assert.equal(env.GITHUB_SHA, revision("HEAD").commit);
  assert(!env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH);
  const root = join(env.RUNNER_TEMP, "package32");
  const site = join(root, "site");
  const load = createRequire(join(site, "package.json"));
  assert.equal(
    load("./package.json").scripts["test:packages"],
    "node scripts/test-packages.mjs --reference",
  );
  const playwright = load("@playwright/test/package.json").version;
  assert.equal(playwright, "1.66.1");
  const test = createRequire(load.resolve("@playwright/test/package.json"));
  const pw = createRequire(test.resolve("playwright/package.json"));
  const core = dirname(pw.resolve("playwright-core/package.json"));
  const shell = JSON.parse(
    readFileSync(join(core, "browsers.json")),
  ).browsers.find((b) => b.name === "chromium-headless-shell");
  assert.equal(shell.revision, "1260");
  assert.equal(shell.browserVersion, "161.0.8219.4");
  const runner = {};
  for (const key of [
    "RUNNER_OS",
    "RUNNER_ARCH",
    "ImageOS",
    "ImageVersion",
    "GITHUB_RUN_ID",
    "GITHUB_RUN_ATTEMPT",
  ]) {
    assert.match(env[key], /^[A-Za-z0-9._-]{1,64}$/);
    runner[key] = env[key];
  }
  seal(root, {
    repository: "Takazudo/zudo-webui",
    candidate: revision("HEAD"),
    product: revision("HEAD^"),
    base: revision("HEAD~4"),
    runner,
    playwright,
    revision: shell.revision,
    node: process.version,
    pnpm: command("pnpm", "-v"),
    npm: command("npm", "-v"),
    lock: digest(readFileSync(join(site, "pnpm-lock.yaml"))),
    distChecksums: digest(readFileSync(join(root, "before"))),
    packages: packages(readFileSync(join(root, "test.log"), "utf8")),
  });
}

main();
