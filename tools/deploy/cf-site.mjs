import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { accessSync, readFileSync } from "node:fs";
import assert from "node:assert/strict";
import config from "../../cloudflare.config.ts";

const cwd = fileURLToPath(new URL("../../", import.meta.url));
const cli = fileURLToPath(new URL("node_modules/cf/bin/cf", import.meta.url));
const args = process.argv.slice(2);
if (
  ![
    "deploy ./dist --dry-run --no-provision",
    "deploy ./dist --no-provision",
  ].includes(args.join(" "))
)
  throw Error("Expected deploy ./dist [--dry-run] --no-provision");
for (const file of ["index.html", "404.html"]) accessSync(cwd + "dist/" + file);
// --no-provision does not prevent cf from publishing configured triggers.
// Check both the source and the pinned CLI's dry-run output against this
// closed list. Even empty domains or routes must stay out of the config.
const worker = {
  name: "zudo-webui",
  compatibilityDate: "2026-12-17",
  workersDev: false,
  previewUrls: false,
  assets: {
    htmlHandling: "auto-trailing-slash",
    notFoundHandling: "404-page",
  },
};
assert.deepEqual(config, { worker }, "Unexpected Worker configuration");
const result = spawnSync(process.execPath, [cli, ...args], {
  cwd,
  stdio: "inherit",
});
if (result.error) throw result.error;
process.exitCode = result.status ?? 1;
if (result.status === 0 && args.includes("--dry-run")) {
  const output =
    cwd + ".cloudflare/output/v1/workers/default/worker.config.json";
  assert.deepEqual(
    JSON.parse(readFileSync(output, "utf8")),
    worker,
    "Unexpected generated Worker configuration",
  );
}
