import { existsSync, globSync, readFileSync, statSync } from "node:fs";
import { load } from "cheerio";
import { join } from "node:path";
import assert from "node:assert/strict";

const files = [...globSync("dist/**/*.html")].sort();
const documents = new Map(
  files.map((file) => [file, load(readFileSync(file, "utf8"))]),
);
const origin = "https://zudo-webui.zudolab.dev";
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

const site = origin;
const search = JSON.parse(readFileSync("dist/search-index.json", "utf8"));
const urls = new Set(search.map((entry) => entry.url));
assert.equal(urls.size, search.length);
assert.equal(
  search.filter((entry) => entry.url.startsWith("/docs/")).length,
  12,
);
assert.equal(
  search.filter((entry) => /^\/examples\/.+\/$/.test(entry.url)).length,
  4,
);
const headers = readFileSync("dist/_headers", "utf8");
for (const [file, $] of documents) {
  const url = file.slice(4).replace(/index\.html$/, "");
  assert.equal($("html").attr("lang"), "ja", file);
  if (["/404.html", "/components/preview/"].includes(url)) {
    assert($("meta[name=robots][content=noindex]").length, file);
    continue;
  }
  if (url !== "/") assert(urls.delete(url), "Missing index entry " + url);
  if (url.startsWith("/recipes/"))
    assert(headers.includes(url + "\n  Link: <" + site + url + ">"));
  else {
    assert.equal($("link[rel=canonical]").attr("href"), site + url, file);
    assert.equal(
      $('meta[property="og:url"]').attr("content"),
      site + url,
      file,
    );
  }
  if (/^\/components\/.+\/$/.test(url)) assert($("article h2").length, file);
}
assert.equal(urls.size, 0);
let checked = 0;
for (const file of globSync("dist/**/*")) {
  if (!statSync(file).isFile()) continue;
  assert(
    !/\.(?:map|zip|env|pem)$|\/(?:tests?|__tests__|node_modules)\/|\.(?:test|spec)\.[jt]s/.test(
      file,
    ),
    file,
  );
  // The published syntax highlighter embeds Rust standard library and
  // public Cargo package paths from the upstream CI runner.
  const bytes = readFileSync(file);
  const body = bytes.toString("utf8");
  const privateData =
    /\/(?:Users|workspace)\/|\/home\/(?!runner\/\.cargo\/registry\/src\/)|\.chatgpt\.site|__tests__\/|BEGIN [A-Z ]*PRIVATE KEY|(?:gh[pousr]_|github_pat_)[\w-]{20,}|(?:token|password|api[_-]?key)\s*[:=]\s*["'][\w-]{16,}["']|https?:\/\/(?:localhost|127\.0\.0\.1)[:/]|sourceMappingURL=|(?:href|src)=["'](?:[^"']*\/)?(?:draft|prototype)\//i;
  assert(
    !privateData.test(body),
    "Review private or development content in " + file,
  );
  if (file.endsWith(".css")) {
    for (const [, target] of body.matchAll(/url\(["']?([^"')]+)["']?\)/g)) {
      if (target.startsWith("data:") || target.startsWith("#")) continue;
      const url = new URL(target, site + file.slice(4));
      assert(
        url.origin === site && existsSync(join("dist", url.pathname)),
        file + " " + target,
      );
    }
  }
  checked++;
}
console.log(
  checked +
    " production files and " +
    search.length +
    " search destinations checked",
);
