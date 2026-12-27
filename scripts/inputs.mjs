import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";

mkdirSync("src/styleguide", { recursive: true });
const names = Array.from(
  readFileSync("src/styles/ui-tokens.css", "utf8").matchAll(
    /^\s*(--[\w-]+):/gm,
  ),
  (m) => m[1],
);
if (new Set(names).size !== names.length)
  throw new Error("Duplicate declaration in base token file");
const docsDir = existsSync("src/content/docs")
  ? "src/content/docs"
  : "src/config/docs";
writeFileSync(
  "src/styleguide/inputs.mjs",
  "export const names = " +
    JSON.stringify(names, null, 2) +
    ";\nexport const docsDir = " +
    JSON.stringify(docsDir) +
    ";\n",
);
