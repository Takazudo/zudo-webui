import { existsSync } from "node:fs";
import { git, history, target, targets } from "./contract.mjs";

console.log(
  JSON.stringify(
    {
      head: git("rev-parse", "HEAD"),
      tree: git("rev-parse", "HEAD^{tree}"),
      changes: git("status", "--short"),
      policyPin: existsSync("tools/release/policy.json"),
      packages: [...targets].map(([slug, directory]) => ({
        slug,
        ...target(slug),
        present: existsSync(directory + "/package.json"),
        lastManifest: history(slug).at(-1) ?? null,
      })),
      remote: "NOT RUN (local status only)",
    },
    null,
    2,
  ),
);
