// Run after build with pnpm exec playwright test -c tests/docs.playwright.ts
import { test, expect } from "@playwright/test";
import { readdirSync, readFileSync } from "node:fs";

for (const file of readdirSync("src/content/docs").filter((f) =>
  f.endsWith(".mdx"),
)) {
  const source = readFileSync("src/content/docs/" + file, "utf8");
  const title = source.match(/^title: "(.+)"$/m)![1];
  test(file, async ({ page, context }) => {
    await context.grantPermissions(["clipboard-read", "clipboard-write"]);
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto("/docs/" + file.slice(0, -4) + "/");
    const article = page.locator("article.zd-content");
    await expect(article.locator("h1").first()).toHaveText(title);
    await page.evaluate(() => document.fonts.ready);
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth),
    ).toBeLessThanOrEqual(390);
    const blocks = source
      .split("\x60\x60\x60")
      .filter((_, i) => i % 2)
      .map((block) => block.slice(block.indexOf("\n") + 1).trim());
    await expect(article.locator("pre")).toHaveCount(blocks.length);
    for (const [i, block] of blocks.entries()) {
      await article
        .getByRole("button", { name: "コードをコピー" })
        .nth(i)
        .click();
      expect(
        await page.evaluate(async () =>
          (await navigator.clipboard.readText()).trim(),
        ),
      ).toBe(block);
    }
  });
}

test("find the layout guide, navigate by keyboard and reload the Tree link", async ({
  page,
}) => {
  await page.goto("/docs/getting-started/");
  await page.getByRole("button", { name: "検索", exact: true }).click();
  await page.locator("[data-search-input]:visible").fill("領域別の密度と組版");
  await expect(page.getByRole("dialog").getByRole("article")).toContainText(
    "領域別の密度と組版",
  );
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL(/\/docs\/layout\//);
  await page.goto("/docs/getting-started/");
  await page.getByRole("link", { name: "密度と Tree" }).press("Enter");
  await expect(page).toHaveURL(/layout\/#tree$/);
  await expect(page.locator("#tree")).toBeInViewport();
  await page.reload();
  await expect(page.locator("#tree")).toBeInViewport();
});

test("token namespaces preserve literal wildcards in every row", async ({
  page,
}) => {
  await page.goto("/docs/colors/");
  const table = page.getByRole("table").filter({
    has: page.getByRole("columnheader", { name: "名前空間" }),
  });
  const cells = table.locator("tbody td:first-child");
  expect(await cells.allInnerTexts()).toEqual([
    "--palette-zui-*",
    "--color-zui-*",
    "--font-zui-*、--text-zui-*、--leading-zui-*",
    "--size-zui-*、--spacing-zui-*",
    "--radius-zui-*",
    "--zw-spacing-*",
    "--draft-*",
  ]);
  await expect(cells.locator("code")).toHaveCount(10);
});
