import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, realpathSync, rmSync } from "node:fs";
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

export function pinnedNpm() {
  const sibling = join(dirname(process.execPath), "npm");
  try {
    assert.equal(process.version, nodeVersion, "Node version");
    const path = realpathSync(sibling);
    const root = dirname(dirname(path));
    assert.equal(path, join(root, "bin", "npm-cli.js"), "npm CLI entry");
    const pkg = JSON.parse(readFileSync(join(root, "package.json"), "utf8"));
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
