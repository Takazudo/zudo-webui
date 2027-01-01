// @vitest-environment node
import { readFileSync, readdirSync } from "node:fs";
import { expect, test } from "vitest";

import { dirname, join } from "node:path";
const dir = "src/content/docs/";
const read = (slug: string) => readFileSync(dir + slug + ".mdx", "utf8");
const categories = {
  "getting-started": [
    "index",
    "tokens",
    "layout",
    "colors",
    "notifications",
    "windows",
  ],
  development: [
    "index",
    "toolchain",
    "environment",
    "frontend",
    "styleguide",
    "page-transitions",
  ],
  products: ["index", "preflight"],
};
test("chapter metadata, order and relative references", () => {
  const files = readdirSync(dir, { recursive: true, encoding: "utf8" }).filter(
    (f) => f.endsWith(".mdx"),
  );
  for (const [category, children] of Object.entries(categories)) {
    for (const [i, child] of children.entries()) {
      const slug = category + "/" + child;
      expect(files).toContain(slug + ".mdx");
      expect(read(slug)).toMatch(
        new RegExp("^sidebar_position: " + (i + 1) + "$", "m"),
      );
    }
  }
  const urls = new Set<string>();
  for (const file of files) {
    const text = read(file.slice(0, -4));
    const url = "/docs/" + file.replace(/(?:\/index)?\.mdx$/, "/");
    expect(urls.has(url)).toBe(false);
    urls.add(url);
    for (const key of ["title", "description", "sidebar_position"])
      expect(text).toMatch(new RegExp("^" + key + ": .+", "m"));
    for (const [, target] of text.matchAll(/\]\(([^)#]+)(?:#[^)]*)?\)/g)) {
      expect(target).not.toMatch(/^\/docs\//);
      if (target.startsWith("."))
        expect(files).toContain(join(dirname(file), target));
    }
  }
  expect(read("getting-started/layout")).toMatch(/^## Tree$/m);
  expect(read("getting-started/index")).toContain("./layout.mdx#tree");
});

test("quick start and checks use scripts supplied by the host", () => {
  const pkg = JSON.parse(readFileSync("package.json", "utf8"));
  const commands = [
    ...read("development/toolchain").matchAll(
      /^mise exec -- pnpm (?:--dir (?:tests\/consumers|tools\/deploy) )?([\w:-]+)/gm,
    ),
  ].map((m) => m[1]);
  expect(commands).toEqual(
    expect.arrayContaining(["build:packages", "test:packages", "test:e2e"]),
  );
  const start = read("getting-started/index");
  const guide = start.slice(
    start.indexOf("## npm から導入する"),
    start.indexOf("## 手元で"),
  );
  expect(guide).toContain("pnpm --dir packages/webui pack");
  expect(guide).toContain("pnpm create @takazudo/zudo-webui my-app");
  expect(guide).toContain("pnpm add @takazudo/zudo-webui");
  expect(readFileSync("README.md", "utf8")).toContain(guide);
  for (const name of commands)
    if (!["install", "exec", "--version"].includes(name))
      expect(pkg.scripts[name]).toBeTruthy();
  expect(read("getting-started/index")).toContain(
    "pnpm install --frozen-lockfile",
  );
  expect(pkg.scripts.dev).toBeTruthy();
});

test("the guide matches both density scales and the source palette", () => {
  const css = readFileSync("src/styles/ui-tokens.css", "utf8");
  const layout = read("getting-started/layout");
  for (const [name, compact, standard] of [
    ["item", "0.25rem", "0.375rem"],
    ["group", "0.5rem", "0.75rem"],
    ["inset", "0.75rem", "1rem"],
  ]) {
    expect(layout).toContain(compact + " / " + standard);
    expect(css).toContain(
      "--spacing-zui-ui-compact-" + name + ": " + compact + ";",
    );
    expect(css).toContain(
      "--spacing-zui-ui-standard-" + name + ": " + standard + ";",
    );
  }
  const colorSample = read("getting-started/colors").split(
    "## 保存ボタンの色を追う",
  )[1];
  for (const [declaration] of colorSample.matchAll(
    /--(?:palette|color)-zui-[\w-]+:[^;]+;/g,
  ))
    expect(css).toContain(declaration);
});
