// The package-owned standalone preview omits the doc color bootstrap.
// Seed it before paint. SG owns subsequent frame overrides via sg:setTheme.
import { readFileSync, writeFileSync } from "node:fs";

function seedPreview() {
  const root = document.documentElement;
  try {
    const mode =
      window.frameElement
        ?.closest("[data-theme]")
        ?.getAttribute("data-theme") ?? localStorage.getItem("zudo-doc-theme");
    if (mode === "dark" || mode === "light") root.dataset.theme = mode;
    const density = window.frameElement
      ?.closest("[data-density]")
      ?.getAttribute("data-density");
    if (density) root.dataset.density = density;
  } catch {
    /* CSS tracks the OS even without storage. */
  }
}
const file = "dist/components/preview/index.html";
const html = readFileSync(file, "utf8");
if (!html.includes("data-sg-preview-doc") || !html.includes("<head>"))
  throw Error("Unexpected SG preview shell");
writeFileSync(
  file,
  html
    .replace(/lang=["']?en["']?/, 'lang="ja"')
    .replace(
      "<head>",
      "<head><script>(" + seedPreview.toString() + ")()</script>",
    ),
);
