import { existsSync, globSync, readFileSync, statSync } from "node:fs";
import { load } from "cheerio";
import { join } from "node:path";
import assert from "node:assert/strict";

const files = [...globSync("dist/**/*.html")].sort();
const documents = new Map(
  files.map((file) => [file, load(readFileSync(file, "utf8"))]),
);
const origin = "http://localhost";
let count = 0;
const bad = [];
for (const [file, $] of documents) {
  const base = new URL(file.slice(4), origin);
  assert($("title").length && $("body").children().length, file + " is empty");
  $("a[href],link[href],script[src],img[src],iframe[src]").each((_, el) => {
    const raw = $(el).attr("href") ?? $(el).attr("src");
    const url = new URL(raw, base);
    if (url.origin !== origin) return;
    let target = join("dist", decodeURIComponent(url.pathname));
    if (existsSync(target) && statSync(target).isDirectory())
      target = join(target, "index.html");
    const hash = decodeURIComponent(url.hash.slice(1));
    if (
      !existsSync(target) ||
      (hash &&
        documents.has(target) &&
        !documents
          .get(target)("[id]")
          .toArray()
          .some((n) => n.attribs.id === hash))
    )
      bad.push(file + " → " + raw);
    count++;
  });
}
for (const route of [
  "index.html",
  "404.html",
  "components/index.html",
  "components/density/index.html",
  "components/preview/index.html",
  "tokens/index.html",
  "docs/getting-started/index.html",
])
  assert(documents.has("dist/" + route), route);
assert(count > 0);
assert(!bad.length, bad.join("\n"));
console.log(
  files.length + " HTML documents, " + count + " local URLs verified",
);
