// @vitest-environment node
import { readFileSync, readdirSync } from "node:fs";
import { expect, test } from "vitest";

const chapters = [
  "getting-started",
  "toolchain",
  "environment",
  "frontend",
  "styleguide",
  "layout",
  "colors",
  "notifications",
  "windows",
  "page-transitions",
  "products",
  "preflight",
];
const dir = "src/content/docs/";
const read = (slug: string) => readFileSync(dir + slug + ".mdx", "utf8");

test("guide entry points and links between chapters", () => {
  const paths = readdirSync(dir);
  for (const [index, slug] of chapters.entries()) {
    expect(paths).toContain(slug + ".mdx");
    expect(read(slug)).toMatch(
      new RegExp("^sidebar_position: " + (index + 1) + "$", "m"),
    );
    for (const [, target] of read(slug).matchAll(/\]\(\/docs\/([^/]+)\//g))
      expect(paths).toContain(target + ".mdx");
  }
  expect(read("layout")).toMatch(/^## Tree$/m);
  expect(read("getting-started")).toContain("/docs/layout/#tree");
});

test("quick start and checks use scripts supplied by the host", () => {
  const pkg = JSON.parse(readFileSync("package.json", "utf8"));
  const commands = [
    ...read("toolchain").matchAll(/^mise exec -- pnpm ([\w:-]+)/gm),
  ].map((m) => m[1]);
  expect(commands).toContain("test:e2e");
  for (const name of commands)
    if (!["install", "exec", "--version"].includes(name))
      expect(pkg.scripts[name]).toBeTruthy();
  expect(read("getting-started")).toContain("pnpm install --frozen-lockfile");
  expect(pkg.scripts.dev).toBeTruthy();
});
