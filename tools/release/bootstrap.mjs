import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { appendFileSync } from "node:fs";
import { join } from "node:path";
import { requiredEnv } from "./contract.mjs";
import { cleanEnv, pinnedNpm, temporary } from "./runtime.mjs";

assert.equal(requiredEnv("GITHUB_JOB"), "prepare", "prepare job only");
const cwd = requiredEnv("RUNNER_TEMP");
const githubPath = requiredEnv("GITHUB_PATH");
const prefix = join(cwd, "pack-tools");

// Validate the CLI before installation and invoke that exact file without a shell.
const { path: cli, evidence } = pinnedNpm();
console.log({ runtime: evidence });
temporary((home) =>
  execFileSync(
    process.execPath,
    [
      cli,
      "install",
      "--prefix",
      prefix,
      "--ignore-scripts",
      "--no-audit",
      "--no-fund",
      "pnpm@12.29.0",
    ],
    { cwd, env: cleanEnv(home), stdio: "inherit" },
  ),
);
appendFileSync(githubPath, join(prefix, "node_modules", ".bin") + "\n");
