import { globSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";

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
const chapters = [...globSync(docsDir + "/*.mdx")]
  .map((file) => {
    const source = readFileSync(file, "utf8");
    const id = file.split(/[\\/]/).pop().slice(0, -4);
    const label = source.match(/^title: "(.+)"$/m)?.[1];
    const order = Number(source.match(/^sidebar_position: (\d+)$/m)?.[1]);
    if (!label || !order) throw Error("Invalid chapter " + file);
    return { id, label, order, href: "/docs/" + id + "/" };
  })
  .sort((a, b) => a.order - b.order);
if (chapters.some((item, i) => item.order !== i + 1))
  throw Error("Invalid chapter sequence");
writeFileSync(
  "src/styleguide/inputs.mjs",
  Object.entries({ names, docsDir, chapters })
    .map(
      ([key, value]) =>
        "export const " + key + " = " + JSON.stringify(value, null, 2) + ";\n",
    )
    .join(""),
);
