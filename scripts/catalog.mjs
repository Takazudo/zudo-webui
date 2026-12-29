// Complete the package-generated document index with the site's own destinations.
// Preserve emitted scripts, island markers, and recipe head equality byte-for-byte.
import { globSync, readFileSync, writeFileSync } from "node:fs";
import { load } from "cheerio";
import config from "../cloudflare.config.ts";
const { worker } = config;

const indexPath = "dist/search-index.json";
const search = JSON.parse(readFileSync(indexPath, "utf8"));
for (const chapter of search) chapter.url = chapter.url.replace(/\/?$/, "/");
const headers = [];
const escape = (value) =>
  value
    .replaceAll("&", "&amp;")
    .replaceAll('"', "&quot;")
    .replaceAll("<", "&lt;");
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
  const $ = load(html);
  const title =
    localized[path] ??
    $("title")
      .text()
      .split(/ [｜|·] zudo-webui/)[0];
  const description = $("article p, main p").first().text().trim();
  const canonical = "https://" + worker.domains[0] + path;
  let tags = "";
  if (path === "/404.html" || path === "/components/preview/") {
    tags = '<meta name="robots" content="noindex">';
  } else {
    // The recipe swaps only <main> when both heads match. A canonical HTTP
    // Link avoids stale metadata after a narrow swap.
    if (path.startsWith("/recipes/")) {
      headers.push(path + "\n  Link: <" + canonical + '>; rel="canonical"');
    } else if (!$('link[rel="canonical"]').length) {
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
      const body = $(
        "article h2, article p, main h1, main p, main nav a, [data-sg-coll-item]",
      )
        .map((_, e) => $(e).text().trim())
        .get()
        .join("\n");
      search.push({
        id: "site-" + path.slice(1, -1).replaceAll("/", "-"),
        title,
        body,
        url: path,
        description,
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
writeFileSync("dist/_headers", headers.join("\n") + "\n");
