import assert from "node:assert/strict";
import { globSync } from "node:fs";

export const origin = "https://zudo-webui.zudolab.dev";

export function chapterRoutes() {
  const routes = new Set();
  for (const file of globSync("**/*.mdx", { cwd: "src/content/docs" })) {
    const path = ("/docs/" + file.replaceAll("\\", "/")).replace(
      /(?:\/index)?\.mdx$/,
      "/",
    );
    assert(!routes.has(path), "Duplicate chapter " + path);
    routes.add(path);
  }
  return routes;
}

// Keep this list explicit. New chapters with the same leaf name must never
// take ownership of an existing bookmark.
export const moves = new Map([["/examples/", "/docs/products/"]]);
for (const [category, names] of Object.entries({
  "getting-started": ["layout", "colors", "notifications", "windows"],
  development: [
    "toolchain",
    "environment",
    "frontend",
    "styleguide",
    "page-transitions",
  ],
  products: ["preflight"],
})) {
  for (const name of names)
    moves.set("/docs/" + name + "/", "/docs/" + category + "/" + name + "/");
}
