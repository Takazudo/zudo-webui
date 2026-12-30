import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  realpathSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import {
  candidate,
  changes,
  checkChain,
  encode,
  git,
  hash,
  history,
  notesDigest,
  paths,
  readFile,
  same,
  target,
} from "./contract.mjs";

/**
 * @template T
 * @param {(directory: string) => T} fn
 */
export function temporary(fn) {
  const dir = mkdtempSync(join(tmpdir(), "webui-release-"));
  try {
    return fn(dir);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}
/**
 * @param {string} home
 * @returns {NodeJS.ProcessEnv}
 */
export function cleanEnv(home) {
  return {
    PATH: process.env.PATH,
    HOME: home,
    CI: "true",
    TZ: "UTC",
    NPM_CONFIG_USERCONFIG: join(home, "empty-user"),
    NPM_CONFIG_GLOBALCONFIG: join(home, "empty-global"),
    NPM_CONFIG_FETCH_RETRIES: "0",
    NPM_CONFIG_IGNORE_SCRIPTS: "true",
  };
}
/** @param {Buffer} bytes */
export function archiveDigest(bytes) {
  return {
    sha256: hash(bytes),
    integrity: "sha512-" + hash(bytes, "sha512", "base64"),
    size: bytes.length,
  };
}
/**
 * @param {Buffer} bytes
 * @param {ReturnType<typeof archiveDigest>} row
 */
export function checkArchive(bytes, row) {
  same(archiveDigest(bytes), {
    sha256: row.sha256,
    integrity: row.integrity,
    size: row.size,
  });
}
/**
 * @param {string} cwd
 * @param {NodeJS.ProcessEnv} env
 * @param {string} home
 */
function pack(cwd, env, home) {
  /** @type {Array<{files:{path:string}[],entryCount:number,filename:string,unpackedSize:number}>} */
  const [meta] = JSON.parse(
    execFileSync(
      "npm",
      [
        "pack",
        "--json",
        "--ignore-scripts",
        "--offline",
        "--pack-destination",
        home,
      ],
      { cwd, env, encoding: "utf8" },
    ),
  );
  const raw = readFileSync(join(home, meta.filename));
  same(meta, {
    size: raw.length,
    integrity: archiveDigest(raw).integrity,
    entryCount: meta.files.length,
    bundled: [],
  });
  assert(
    meta.files.length > 1 && meta.files.some((f) => f.path === "package.json"),
    "empty package",
  );
  for (const f of meta.files) {
    assert(
      !/(^|\/)(?:\.\.?|\.npmrc|\.env[^/]*|node_modules|notes|contract|packages|.*\.tgz)(\/|$)/i.test(
        f.path,
      ),
      "unexpected archive member",
    );
  }
  return { raw, meta };
}
/**
 * @param {string} root
 * @param {string} slug
 * @param {string} v
 * @param {string} home
 * @param {{version:string,integrity:string} | undefined} [webui]
 */
export function assemble(root, slug, v, home, webui) {
  const { name, directory } = target(slug);
  const cwd = join(root, directory);
  assert.equal(realpathSync(cwd), cwd);
  const path = join(cwd, "package.json");
  const pkg = JSON.parse(readFile(path));
  const repository = {
    type: "git",
    url: "git+https://github.com/Takazudo/zudo-webui.git",
    directory,
  };
  same(pkg, { name, repository });
  assert(
    pkg.private !== true &&
      !pkg.publishConfig &&
      !pkg.tag &&
      !pkg.dist &&
      !pkg.bundleDependencies &&
      !pkg.bundledDependencies &&
      !pkg.workspaces &&
      !existsSync(join(cwd, ".npmrc")),
    "unsafe package settings",
  );
  /** @type {Record<string,Record<string,string>>} */
  const dependencies = {};
  for (const field of [
    "dependencies",
    "optionalDependencies",
    "peerDependencies",
    "devDependencies",
  ]) {
    dependencies[field] = pkg[field] ?? {};
    assert.equal(
      Object.getPrototypeOf(dependencies[field]),
      Object.prototype,
      field,
    );
    for (const [dep, spec] of Object.entries(dependencies[field])) {
      assert(
        typeof spec === "string" &&
          /^[0-9.*xX^~<>=| -]+$/.test(spec) &&
          /[0-9*]/.test(spec),
        "registry dependency required",
      );
      assert(
        dep !== name && dep !== target("create-zudo-webui").name,
        "package dependency cycle",
      );
      if (dep === target("zudo-webui").name)
        assert.equal(spec, webui?.version, "webui dependency");
    }
  }
  // The version and lifecycle scripts of the workspace never enter the candidate.
  delete pkg.scripts;
  const env = cleanEnv(home);
  /** @param {string} version */
  function build(version) {
    writeFileSync(path, encode({ ...pkg, version }));
    const result = pack(cwd, env, home);
    same(result.meta, { name, version });
    return result;
  }
  const candidateHash = hash(build("0.0.0").raw);
  const { raw, meta } = build(v);
  return {
    raw,
    receipt: {
      name,
      directory,
      repository,
      dependencies,
      webui: webui ?? null,
      candidate: candidateHash,
      ...archiveDigest(raw),
      files: meta.entryCount,
      unpacked: meta.unpackedSize,
    },
  };
}
/**
 * @param {string} source
 * @param {string} slug
 * @param {string} v
 * @param {{version:string,integrity:string} | undefined} webui
 */
function recreate(source, slug, v, webui) {
  return temporary((home) => {
    const root = join(home, "source");
    mkdirSync(root);
    const archive = join(home, "source.tar");
    execFileSync("git", ["archive", "--format=tar", "-o", archive, source]);
    execFileSync("tar", ["-xf", archive, "-C", root]);
    if (existsSync(join(root, "scripts/build-packages.mjs"))) {
      /** @type {import("node:child_process").ExecFileSyncOptions} */
      const options = { cwd: root, env: cleanEnv(home), stdio: "inherit" };
      assert.equal(
        execFileSync("pnpm", ["-v"], {
          cwd: root,
          env: options.env,
          encoding: "utf8",
        }).trim(),
        "12.29.0",
      );
      execFileSync(
        "pnpm",
        ["install", "--frozen-lockfile", "--ignore-scripts"],
        options,
      );
      execFileSync("node", ["scripts/build-packages.mjs"], options);
    }
    return assemble(root, slug, v, home, webui);
  });
}
/**
 * @param {string} slug
 * @param {string} v
 */
export function rehearse(slug, v, prepare = false) {
  assert.equal(git("status", "--porcelain"), "", "clean checkout required");
  const { notes, manifest } = paths(slug, v);
  const source = prepare
    ? git("rev-parse", "HEAD^")
    : JSON.parse(readFile(manifest)).source;
  if (prepare)
    assert.deepEqual(
      changes(source),
      [{ status: "A", path: notes }],
      "commit only the notes first",
    );
  else same(candidate(source), { slug, version: v });
  const prior = history(slug, source);
  let webui;
  if (slug === "create-zudo-webui") {
    const ui = history("zudo-webui", source).at(-1);
    assert(ui, "release webui first");
    webui = { version: ui.version, integrity: ui.integrity };
  }
  const one = recreate(source, slug, v, webui);
  const two = recreate(source, slug, v, webui);
  assert(one.raw.equals(two.raw), "non-reproducible package");
  assert.deepEqual(one.receipt, two.receipt);
  const row = {
    slug,
    version: v,
    previous: prior.at(-1)?.version ?? null,
    source,
    notes: notesDigest(readFile(notes)),
    ...one.receipt,
  };
  checkChain([...prior, row], slug);
  if (prepare) {
    mkdirSync(dirname(manifest), { recursive: true });
    assert.equal(realpathSync(dirname(manifest)), resolve(dirname(manifest)));
    writeFileSync(manifest, encode(row), { flag: "wx" });
  } else assert.equal(encode(row), readFile(manifest), "manifest drift");
  console.log(
    encode({
      head: git("rev-parse", "HEAD"),
      manifest: hash(encode(row)),
      ...row,
    }),
  );
  return one.raw;
}

if (import.meta.main) {
  const [flag, slug, mode, v, ...rest] = process.argv.slice(2);
  assert(
    flag === "--package" &&
      ["--prepare", "--verify"].includes(mode) &&
      !rest.length,
    "--package <slug> --prepare|--verify <version>",
  );
  rehearse(slug, v, mode === "--prepare");
}
