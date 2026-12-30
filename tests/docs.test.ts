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
    ...read("development/toolchain").matchAll(/^mise exec -- pnpm ([\w:-]+)/gm),
  ].map((m) => m[1]);
  expect(commands).toContain("test:e2e");
  for (const name of commands)
    if (!["install", "exec", "--version"].includes(name))
      expect(pkg.scripts[name]).toBeTruthy();
  expect(read("getting-started/index")).toContain(
    "pnpm install --frozen-lockfile",
  );
  expect(pkg.scripts.dev).toBeTruthy();
});
