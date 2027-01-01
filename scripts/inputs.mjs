import { mkdirSync, readFileSync, writeFileSync } from "node:fs";

import { join } from "node:path";
import { definePlugin } from "@takazudo/zfb/plugins";
import { load } from "cheerio";

export function generateInputs() {
  mkdirSync("src/styleguide", { recursive: true });
  const names = Array.from(
    readFileSync("src/styles/ui-tokens.css", "utf8").matchAll(
      /^\s*(--[\w-]+):/gm,
    ),
    (m) => m[1],
  );
  if (new Set(names).size !== names.length)
    throw new Error("Duplicate declaration in base token file");
  const docsDir = "src/content/docs";
  writeFileSync(
    "src/styleguide/inputs.mjs",
    Object.entries({ names, docsDir })
      .map(
        ([key, value]) =>
          "export const " +
          key +
          " = " +
          JSON.stringify(value, null, 2) +
          ";\n",
      )
      .join(""),
  );
}

if (import.meta.main) generateInputs();

// SG 0.16 renders the source list before all dashboards. Move that one
// section in static HTML so reading, tab and visual order agree even offline.
export default definePlugin({
  name: "token-reading-order",
  postBuild({ outDir }) {
    const file = join(outDir, "tokens/index.html");
    const $ = load(readFileSync(file, "utf8"));
    const scopes = $("article [data-sg-scopes]");
    if (scopes.length !== 1) throw Error("Unexpected SG declaration list");
    scopes
      .children("p")
      .text(
        "各スコープの宣言を CSS の記述順に示します。出典はファイル名、行、列の順です。",
      );
    scopes.parent().append(scopes);
    writeFileSync(file, $.html());
  },
});
