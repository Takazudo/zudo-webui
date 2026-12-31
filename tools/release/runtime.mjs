import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import {
  lstatSync,
  readlinkSync,
  mkdtempSync,
  readFileSync,
  realpathSync,
  rmSync,
} from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";

export const nodeVersion = "v26.15.0";
export const npmVersion = "11.21.3";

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

// Require both the package declaration and the executable's own answer.
/**
 * @param {unknown} name
 * @param {unknown} version
 * @param {() => string} probe
 */
export function checkNpmVersion(name, version, probe) {
  assert.equal(name, "npm", "expected npm package");
  assert.equal(version, npmVersion, "npm package version");
  const reported = probe();
  assert.equal(reported, npmVersion, "npm executable version");
  return reported;
}

// Exact sources for the Linux toolchains used by checks and publication.
// jdx/mise v2026.12.20 src/plugins/core/assets/node_npm_shim
const miseShim =
  "b5b9e4ea55578d78472243a8c65cf0d27264a226d4596ea7203379b42a167192";
// nodejs/node v26.15.0 deps/npm/{bin/npm-cli.js,lib/cli.js}
const cliEntry =
  "8e5f6f3429f8cdbe693cdc29904e9d5a7b127a494bd15c804bd54c7403bfcbe7";
const cliModule =
  "67666f06479f9b0bbc01412c198caadd4287d34d5ed74a02871ea78f186451e7";

/** @param {string} file */
function regular(file) {
  assert.equal(realpathSync(file), file, "unexpected npm symlink");
  assert(lstatSync(file).isFile(), "expected regular npm file");
  return readFileSync(file);
}

/** @param {string} file */
function digest(file) {
  return createHash("sha256").update(regular(file)).digest("hex");
}

// mise replaces the standard link with its own shim. Never execute the shim.
/** @param {string} node */
export function npmCliPath(node) {
  assert.equal(realpathSync(node), node, "unexpected Node symlink");
  const prefix = dirname(dirname(node));
  assert.equal(node, join(prefix, "bin", "node"), "Node layout");
  const sibling = join(prefix, "bin", "npm");
  const path = join(prefix, "lib/node_modules/npm/bin/npm-cli.js");
  if (lstatSync(sibling).isSymbolicLink()) {
    const target = readlinkSync(sibling);
    assert(
      target === "../lib/node_modules/npm/bin/npm-cli.js" || target === path,
      "unexpected npm link",
    );
    assert.equal(realpathSync(sibling), path, "npm CLI target");
  } else {
    assert.equal(digest(sibling), miseShim, "unrecognized mise npm shim");
  }
  return path;
}

/** @param {string} node */
export function npmEntry(node) {
  const path = npmCliPath(node);
  assert.equal(digest(path), cliEntry, "npm CLI entry");
  const root = dirname(dirname(path));
  assert.equal(digest(join(root, "lib/cli.js")), cliModule, "npm CLI module");
  const pkg = JSON.parse(regular(join(root, "package.json")).toString("utf8"));
  assert.equal(pkg.bin?.npm, "bin/npm-cli.js", "npm bin declaration");
  return { path, pkg };
}

export function pinnedNpm() {
  const sibling = join(dirname(process.execPath), "npm");
  try {
    assert.equal(process.version, nodeVersion, "Node version");
    const { path, pkg } = npmEntry(process.execPath);
    // Never execute an unexpected package just to ask for its version.
    const reported = checkNpmVersion(pkg.name, pkg.version, () =>
      temporary((home) =>
        execFileSync(process.execPath, [path, "--version"], {
          cwd: home,
          env: cleanEnv(home),
          encoding: "utf8",
          timeout: 15000,
        }).trim(),
      ),
    );
    return {
      path,
      npm: createRequire(path),
      evidence: {
        node: process.version,
        execPath: process.execPath,
        npm: reported,
        cli: path,
      },
    };
  } catch (cause) {
    throw new Error(
      "Release blocked: expected Node " +
        nodeVersion +
        " with npm " +
        npmVersion +
        " at " +
        sibling +
        " (running " +
        process.version +
        "). PATH fallback disabled. " +
        (cause instanceof Error ? cause.message : "runtime check failed"),
      { cause },
    );
  }
}

if (import.meta.main) console.log(JSON.stringify(pinnedNpm().evidence));
