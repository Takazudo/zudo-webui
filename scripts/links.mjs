import { existsSync, globSync, readFileSync, statSync } from "node:fs";
import { names } from "../src/styleguide/inputs.mjs";
import { load } from "cheerio";
import { join } from "node:path";
import assert from "node:assert/strict";
import { origin, moves, chapterRoutes } from "./routes.mjs";

const files = [...globSync("dist/**/*.html")].sort();
const documents = new Map(
  files.map((file) => [file, load(readFileSync(file, "utf8"))]),
);

let count = 0;
const bad = [];
for (const [file, $] of documents) {
  const base = new URL(file.slice(4), origin);
  assert($("title").length && $("body").children().length, file + " is empty");
  if ($(".zui-route-status").length) {
    const enabled = $('meta[name="zfb-view-transitions-enabled"]');
    const fallback = $('meta[name="zfb-view-transitions-fallback"]');
    assert.equal(enabled.length, 1, file);
    assert.equal(enabled.attr("content"), "true", file);
    assert.equal(fallback.length, 1, file);
    assert.equal(fallback.attr("content"), "swap", file);
  }
  $("a[href],link[href],script[src],img[src],iframe[src]").each((_, el) => {
    const raw = $(el).attr("href") ?? $(el).attr("src");
    const url = new URL(raw, base);
    if (url.origin !== origin) return;
    assert(
      !moves.has(url.pathname.replace(/\/?$/, "/")),
      file + " contains obsolete link " + raw,
    );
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
  "docs/development/index.html",
  "docs/products/index.html",
  "collections/zudo-icons/index.html",
  ...["doc", "team", "pattern", "plan"].map(
    (slug) => "examples/" + slug + "/index.html",
  ),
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
assert.equal(new Set(search.map((row) => row.id)).size, search.length);
const tokenIndex = search.find((row) => row.url === "/tokens/");
assert.deepEqual(
  tokenIndex.description.split(" · ").slice(1).sort(),
  [...names].sort(),
);
const chapters = chapterRoutes();
assert.deepEqual(
  new Set([...urls].filter((path) => path.startsWith("/docs/"))),
  chapters,
);
assert.equal(
  [...urls].filter((path) => path.startsWith("/examples/")).length,
  4,
);
for (const [from, to] of moves) {
  assert(!moves.has(to) && chapters.has(to), from);
  const $ = documents.get("dist" + from + "index.html");
  assert($ && $("a").length === 1 && $("a").attr("href") === to, from);
  assert.equal($("link[rel=canonical]").attr("href"), origin + to, from);
}
const transitions = documents.get(
  "dist/docs/development/page-transitions/index.html",
);
for (const href of [
  "https://zfb.zudolab.dev/ja/docs/recipes/page-transitions/",
  "https://github.com/Takazudo/zfb-example-page-transition",
  "https://zfb-example-page-transition.zudolab.dev/",
  "https://zfb-example-page-transition-overlay.zudolab.dev/",
  "https://zfb-example-page-transition-dialog.zudolab.dev/#sun",
])
  assert(transitions('article a[href="' + href + '"]').length, href);
for (const [file, $] of documents) {
  const url = file.slice(4).replace(/index\.html$/, "");
  assert.equal($("html").attr("lang"), "ja", file);
  if (moves.has(url) || ["/404.html", "/components/preview/"].includes(url)) {
    assert($("meta[name=robots][content=noindex]").length, file);
    continue;
  }
  if (url !== "/") assert(urls.delete(url), "Missing index entry " + url);
  assert.equal($("link[rel=canonical]").length, 1, file);
  assert.equal($("link[rel=canonical]").attr("href"), site + url, file);
  assert.equal($('meta[property="og:url"]').attr("content"), site + url, file);
  if (/^\/components\/.+\/$/.test(url)) assert($("article h2").length, file);
}
assert.equal(urls.size, 0);
let checked = 0;
for (const file of globSync("dist/**/*")) {
  if (!statSync(file).isFile()) continue;
  assert(
    !/\.(?:map|zip|env|pem|tar|tgz|tar\.gz)$|\/(?:tests?|__tests__|node_modules|recipes)\/|\.(?:test|spec)\.[jt]s/.test(
      file,
    ),
    file,
  );
  // The published syntax highlighter embeds Rust standard library and
  // public Cargo package paths from the upstream CI runner.
  const bytes = readFileSync(file);
  let body = bytes.toString("utf8");
  // SG labels the CSS swatches with data-token. Recognize only the exact
  // empty elements and known public names. Scan everything else unchanged.
  if (file === "dist/tokens/index.html")
    body = body.replace(/<dd data-token="(--[\w-]+)"><\/dd>/g, (tag, name) =>
      names.includes(name) ? "" : tag,
    );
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
