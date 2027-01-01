// Complete the package-generated document index with the site's own destinations.
// Edit the original HTML to preserve island markers and script text.
import { mkdirSync, globSync, readFileSync, writeFileSync } from "node:fs";
import { load } from "cheerio";
import { products } from "../src/examples/fixtures.ts";
import { moves, origin as siteOrigin } from "./routes.mjs";

const indexPath = "dist/search-index.json";
const search = JSON.parse(readFileSync(indexPath, "utf8"));
for (const chapter of search)
  chapter.url = chapter.url.replace(/(?:\/index)?\/?$/, "/");
const escape = (value) =>
  value
    .replaceAll("&", "&amp;")
    .replaceAll('"', "&quot;")
    .replaceAll("<", "&lt;");
const exampleDescriptions = new Map(
  Object.entries(products).map(([id, [, description]]) => [
    "/examples/" + id + "/",
    description,
  ]),
);
const localized = {
  "/components/": "コンポーネント",
  "/tokens/": "デザイントークン",
  "/collections/zudo-icons/": "アイコン一覧 · zudo-icons Rounded",
};
for (const file of [
  ...globSync("dist/**/index.html"),
  "dist/404.html",
].sort()) {
  let html = readFileSync(file, "utf8");
  const path = file.slice(4).replace(/index\.html$/, "");
  if (moves.has(path)) throw Error("Bookmark shadows a page: " + path);
  const $ = load(html, { sourceCodeLocationInfo: true });
  // zudo-doc 19 enables ClientRouter without exposing its fallback option.
  // SiteMotion requires swap. Keep the existing router and all island bytes.
  if ($('[data-zfb-transition-persist="site-motion"]').length) {
    const fallback = $('head meta[name="zfb-view-transitions-fallback"]');
    const value = fallback.attr("content");
    if (fallback.length !== 1 || (value !== "animate" && value !== "swap"))
      throw Error("Unexpected ClientRouter fallback in " + file);
    if (value === "animate") {
      const { startOffset, endOffset } =
        fallback[0].sourceCodeLocation.attrs.content;
      html =
        html.slice(0, startOffset) + 'content="swap"' + html.slice(endOffset);
    }
  }
  const title =
    localized[path] ??
    $("title")
      .text()
      .split(/ [｜|·] zudo-webui/)[0];
  // Filter the extraction tree only. Hidden comparison panes and empty
  // states still belong in the emitted interactive pages.
  const example = exampleDescriptions.get(path);
  if (example)
    $("main [hidden], main [aria-hidden=true], main template").remove();
  const description = example ?? $("article p, main p").first().text().trim();
  const canonical = siteOrigin + path;
  let tags = "";
  if (path === "/404.html" || path === "/components/preview/") {
    tags = '<meta name="robots" content="noindex">';
  } else {
    if (!$('link[rel="canonical"]').length) {
      tags =
        '<link rel="canonical" href="' +
        canonical +
        '"><meta property="og:url" content="' +
        canonical +
        '">';
      if (!$('meta[property="og:title"]').length)
        tags += '<meta property="og:title" content="' + escape(title) + '">';
      if (description && !$('meta[name="description"]').length)
        tags +=
          '<meta name="description" content="' +
          escape(description.slice(0, 130)) +
          '">';
    }
    if (path !== "/" && !path.startsWith("/docs/")) {
      const lines = $(
        example
          ? "main h1, main h2, main article p, main nav a"
          : "article h2, article p, main h1, main p, main nav a, [data-sg-coll-item]",
      )
        .map((_, e) => $(e).text().trim())
        .get();
      // The search widget excerpts the description first. Include each
      // displayed declaration name once, even across scopes and themes.
      let snippet = description;
      if (path === "/tokens/") {
        const names = $("article li code")
          .map(
            (_, e) =>
              $(e)
                .text()
                .match(/^(--[\w-]+):/)?.[1],
          )
          .get();
        snippet = ["CSS 変数の宣言と適用範囲", ...new Set(names)].join(" · ");
      }
      search.push({
        id: "site-" + path.slice(1, -1).replaceAll("/", "-"),
        title,
        body: (example ? [...new Set(lines)] : lines).join("\n"),
        url: path,
        description: snippet,
      });
    }
  }
  html = html
    .replace("</head>", tags + "</head>")
    .replace(
      /^[ \t]*\/\/ header comment there and search-widget-script\/__tests__\/scoring\.test\.ts\./gm,
      "",
    );
  writeFileSync(file, html);
}
writeFileSync(indexPath, JSON.stringify(search));
// Workers handle exact redirects before serving assets. A basic static server
// serves the same bookmark as a noindex page with a fixed, same-site target.
const rules = [];
for (const [from, to] of moves) {
  for (const path of [from.slice(0, -1), from])
    rules.push(path + " " + to + " 301");
  mkdirSync("dist" + from, { recursive: true });
  writeFileSync(
    "dist" + from + "index.html",
    `<!doctype html>
<html lang="ja"><head><meta charset="utf-8"><title>ページを移動しました</title>
<meta name="robots" content="noindex">
<link rel="canonical" href="${siteOrigin}${to}">
<script>location.replace("${to}" + location.search + location.hash)</script>
<noscript><meta http-equiv="refresh" content="0;url=${to}"></noscript>
</head><body><a href="${to}">移転先を開く</a></body></html>
`,
  );
}
writeFileSync("dist/_redirects", rules.join("\n") + "\n");
