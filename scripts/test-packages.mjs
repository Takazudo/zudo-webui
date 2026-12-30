import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import {
  copyFileSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  realpathSync,
  rmSync,
  statSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve, sep } from "node:path";
import { verifyBrowser } from "./test-packages-browser.mjs";

const root = resolve(import.meta.dirname, "..");
const temp = mkdtempSync(join(tmpdir(), "webui packages "));
const read = (path) => readFileSync(path, "utf8");
const json = (path) => JSON.parse(read(path));
const run = (cwd, command, ...args) =>
  execFileSync(command, args, {
    cwd,
    encoding: "utf8",
    stdio: ["ignore", "pipe", "inherit"],
  });
const pnpm = (cwd, ...args) => console.log(run(cwd, "pnpm", ...args));
const ui = "@takazudo/zudo-webui";
const cli = "@takazudo/create-zudo-webui";
const hash = (path) =>
  createHash("sha256").update(readFileSync(path)).digest("hex");

function pack(folder, name) {
  const source = join(root, "packages", folder);
  const manifest = json(join(source, "package.json"));
  // The release submitter owns public access and registry settings.
  assert(!Object.hasOwn(manifest, "publishConfig"));
  const file =
    "takazudo-" + name.split("/")[1] + "-" + manifest.version + ".tgz";
  const tarball = join(temp, file);
  pnpm(source, "pack", "--pack-destination", temp);
  const files = run(temp, "tar", "-tzf", file).trim().split("\n");
  assert(files.every((f) => f.startsWith("package/") && !f.includes("..")));
  const isolated = join(temp, folder);
  mkdirSync(isolated);
  run(temp, "tar", "-xzf", file, "--strip-components=1", "-C", isolated);
  const pkg = json(join(isolated, "package.json"));
  assert.equal(pkg.name, name);
  assert(!Object.hasOwn(pkg, "publishConfig"));
  assert.equal(pkg.version, manifest.version);
  assert.equal(pkg.repository.type, "git");
  assert.equal(
    pkg.repository.url,
    "git+https://github.com/Takazudo/zudo-webui.git",
  );
  assert.equal(pkg.repository.directory, "packages/" + folder);
  assert(!pkg.private && !pkg.scripts);
  assert(files.includes("package/README.md"));
  if (name === ui) {
    assert.deepEqual(Object.keys(pkg.exports).sort(), [
      ".",
      "./icons",
      "./style.css",
      "./tokens.css",
    ]);
    assert.deepEqual(pkg.peerDependencies, {
      "@takazudo/zfb": "10.2.0",
      "@takazudo/zfb-runtime": "10.2.0",
    });
    assert.deepEqual(pkg.dependencies, { "@takazudo/zudo-icons": "0.3.0" });
    assert(!read(join(isolated, "dist/tokens.css")).includes(".zui-tree"));
  } else assert(statSync(join(isolated, "cli.mjs")).mode & 0o111);
  for (const entry of files) {
    const path = entry.slice(8);
    const text = read(join(isolated, path));
    assert(!text.includes(root) && !text.includes(temp));
    assert.doesNotMatch(
      text,
      /node_modules\/\.pnpm|@takazudo\/(?:zudo-doc|zudo-sg|zdtp)/,
    );
    if (name === ui && path.startsWith("dist/")) {
      assert.match(path, /\.(?:d\.ts|js|css)$/);
      for (const [, spec] of text.matchAll(
        /(?:from |import\()["'](\.[^"']+)["']/g,
      )) {
        const resolved = resolve(dirname(join(isolated, path)), spec);
        assert(
          resolved.startsWith(isolated + sep) && existsSync(resolved),
          spec,
        );
      }
      assert.doesNotMatch(
        text,
        /\.stories\b|@font-face|@import |\.tsx\b|zudo-doc|zudo-sg|zdtp/,
      );
    } else
      assert(["package.json", "README.md", ...pkg.files].includes(path), path);
  }
  // The unpacked release must be packable on its own, with identical contents.
  pnpm(isolated, "pack", "--pack-destination", isolated);
  assert.equal(hash(tarball), hash(join(isolated, file)));
  console.log(
    name,
    files.length,
    "files",
    statSync(tarball).size,
    "bytes",
    hash(tarball),
  );
  return tarball;
}

function project(name, dependencies) {
  const path = join(temp, name);
  mkdirSync(path);
  writeFileSync(
    join(path, "package.json"),
    JSON.stringify({ private: true, type: "module", dependencies }),
  );
  writeFileSync(
    join(path, "pnpm-workspace.yaml"),
    "packages: []\nautoInstallPeers: false\n",
  );
  pnpm(path, "install");
  return path;
}

try {
  assert(!temp.startsWith(root + sep));
  for (let dir = temp; dirname(dir) !== dir; dir = dirname(dir))
    assert(
      !existsSync(join(dir, "node_modules")) &&
        !existsSync(join(dir, "pnpm-workspace.yaml")),
      dir,
    );
  const web = pack("webui", ui);
  const generator = pack("create-zudo-webui", cli);
  const runner = project("runner", { [cli]: "file:" + generator });
  const bin = join(runner, "node_modules/.bin/create-zudo-webui");
  assert.match(run(temp, bin, "--help"), /Usage:/);
  mkdirSync(join(temp, "empty"));
  symlinkSync(web, join(temp, "link.tgz"));
  const sentinel = join(temp, "existing");
  writeFileSync(sentinel, "残す");
  mkdirSync(join(temp, "full"));
  writeFileSync(join(temp, "full/package.json"), "残す");
  symlinkSync("full", join(temp, "link"));
  symlinkSync("missing", join(temp, "dangling"));
  for (const args of [
    [],
    ["--unknown"],
    ["empty"],
    ["bad", "--webui-tarball", "link.tgz"],
    ["existing"],
    ["full"],
    ["link"],
    ["link/sub"],
    ["dangling"],
    ["bad", "--webui-tarball"],
    ["bad", "--webui-tarball", "missing.tgz"],
    ["bad", "--x"],
  ]) {
    const r = spawnSync(bin, args, { cwd: temp, encoding: "utf8" });
    assert.equal(r.status, 1, JSON.stringify(args));
    assert.match(r.stderr, /create-zudo-webui:/);
  }
  assert.equal(read(sentinel), "残す");
  assert.equal(read(join(temp, "full/package.json")), "残す");
  for (const name of ["bad", "missing", "full/sub"])
    assert(!existsSync(join(temp, name)));
  run(temp, bin, "normal mode");
  assert.equal(
    json(join(temp, "normal mode/package.json")).dependencies[ui],
    json(join(temp, "webui/package.json")).version,
  );
  const app = join(temp, "sample");
  console.log(run(temp, bin, "sample", "--webui-tarball", web));
  const deps = json(join(app, "package.json")).dependencies;
  assert.equal(deps[ui], "file:" + web);
  assert(!existsSync(join(app, "node_modules")));
  pnpm(app, "install");
  pnpm(app, "check");
  pnpm(app, "build");
  assert.doesNotMatch(
    read(join(app, "pnpm-lock.yaml")),
    /zudo-doc|zudo-sg|zdtp/,
  );
  const consumer = project("typescript", {
    ...deps,
    typescript: "5.9.3",
    "@types/node": "22.20.8",
  });
  copyFileSync(
    join(root, "tests/packages/consumer.tsx.txt"),
    join(consumer, "consumer.tsx"),
  );
  pnpm(
    consumer,
    "exec",
    "tsc",
    "--noEmit",
    "--strict",
    "--module",
    "esnext",
    "--moduleResolution",
    "bundler",
    "--jsx",
    "react-jsx",
    "--jsxImportSource",
    "@takazudo/zfb/zudo-react",
    "--target",
    "esnext",
    "consumer.tsx",
  );
  run(
    consumer,
    process.execPath,
    "--input-type=module",
    "-e",
    `
    import assert from "node:assert/strict";
    import * as api from "@takazudo/zudo-webui";
    import { Icon } from "@takazudo/zudo-webui/icons";
    assert.equal(api.Icon,Icon);
    for (const name of ["Tree","Button","Dialog","Notice","Icon","installMotion","bindPortalScope"])
      assert.equal(typeof api[name],"function",name);
    for (const suffix of ["","/icons","/style.css","/tokens.css"])
      assert(import.meta.resolve("@takazudo/zudo-webui"+suffix).startsWith(new URL("./node_modules/",import.meta.url).href));
  `,
  );
  const css = realpathSync(join(temp, "webui/dist/style.css"));
  assert.equal(hash(css), hash(join(root, "dist/zudo-ui.css")));
  console.log("style.css", statSync(css).size, hash(css));
  await verifyBrowser(join(app, "dist"), css, join(root, "dist"));
  console.log("Package checks passed");
} finally {
  rmSync(temp, { recursive: true, force: true });
}
