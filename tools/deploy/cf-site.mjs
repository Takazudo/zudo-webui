import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { accessSync } from "node:fs";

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
const result = spawnSync(process.execPath, [cli, ...args], {
  cwd,
  stdio: "inherit",
});
if (result.error) throw result.error;
process.exitCode = result.status ?? 1;
