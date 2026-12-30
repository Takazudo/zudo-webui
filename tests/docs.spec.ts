// Run after build with pnpm exec playwright test -c tests/docs.playwright.ts
import { load } from "cheerio";
import { test, expect } from "@playwright/test";
import { readdirSync, readFileSync } from "node:fs";

for (const file of readdirSync("src/content/docs", {
  recursive: true,
  encoding: "utf8",
}).filter((f) => f.endsWith(".mdx"))) {
  const source = readFileSync("src/content/docs/" + file, "utf8");
  const title = source.match(/^title: "(.+)"$/m)![1];
  test(file, async ({ page, context }) => {
    await context.grantPermissions(["clipboard-read", "clipboard-write"]);
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto("/docs/" + file.replace(/(?:\/index)?\.mdx$/, "/"));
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
  await expect(page).toHaveURL(/\/docs\/getting-started\/layout\//);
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
  await page.goto("/docs/getting-started/colors/");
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

const sections = [
  ["使い方", "getting-started"],
  ["開発基盤", "development"],
  ["製品別の作例", "products"],
] as const;
for (const [label, slug] of sections) {
  const root = "/docs/" + slug + "/";
  const expected = readdirSync("src/content/docs/" + slug)
    .filter((f) => f.endsWith(".mdx"))
    .map((f) => root + (f === "index.mdx" ? "" : f.slice(0, -4) + "/"))
    .sort();
  test(label + " header, history and drawer", async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto("/");
    await expect(
      page.getByRole("link", { name: "使い方から読み始める" }),
    ).toHaveAttribute("href", "/docs/getting-started/");
    await page
      .locator("header[data-header]")
      .getByRole("link", { name: label, exact: true })
      .filter({ visible: true })
      .press("Enter");
    await expect(page).toHaveURL(root);
    for (const selector of ["#desktop-sidebar", "header aside"]) {
      if (selector === "header aside") {
        await page.setViewportSize({ width: 390, height: 844 });
        await page.getByRole("button", { name: "サイドバーを開く" }).click();
      }
      const nav = page.locator(selector);
      await expect(nav).toBeInViewport();
      expect(
        await nav
          .locator('a[href^="/docs/"]')
          .evaluateAll((links) =>
            links.map((a) => a.getAttribute("href")).sort(),
          ),
      ).toEqual(expected);
    }
    await page.goBack();
    await expect(page).toHaveURL("/");
  });
}
test("without JavaScript all chapters retain their heading and working internal links", async ({
  browser,
  baseURL,
}) => {
  test.setTimeout(90000);
  const context = await browser.newContext({
    javaScriptEnabled: false,
    baseURL,
  });
  const page = await context.newPage();
  for (const file of readdirSync("src/content/docs", {
    recursive: true,
    encoding: "utf8",
  }).filter((f) => f.endsWith(".mdx"))) {
    const url = "/docs/" + file.replace(/(?:\/index)?\.mdx$/, "/");
    await page.goto(url);
    await expect(page.locator("article h1").first()).toBeVisible();
    await expect(page.locator("article p").first()).toBeVisible();
    for (const href of await page
      .locator("article a[href]")
      .evaluateAll((links) =>
        links.map((a) => (a as HTMLAnchorElement).href),
      )) {
      const link = new URL(href);
      if (link.origin !== new URL(page.url()).origin) continue;
      const html = readFileSync("dist" + link.pathname + "index.html", "utf8");
      if (link.hash)
        expect(
          load(html)("[id]")
            .toArray()
            .some(
              (el) => el.attribs.id === decodeURIComponent(link.hash.slice(1)),
            ),
          href,
        ).toBe(true);
    }
  }
  await context.close();
});
test("token dashboards precede declarations in DOM and on screen", async ({
  page,
}) => {
  await page.goto("/tokens/");
  const scopes = page.locator("[data-sg-scopes]");
  await expect(scopes).toHaveCount(1);
  await expect(
    page.locator("[data-sg-token-dashboard] > *").first(),
  ).toBeVisible();
  await expect(page.locator("[data-sg-token-dashboard]")).toHaveCount(3);
  expect(
    await scopes.evaluate((el) =>
      Array.from(
        el.parentElement!.querySelectorAll(
          ":scope > div > h2, [data-sg-token-dashboard]",
        ),
      )
        .filter((h) => !el.contains(h))
        .map(
          (h) =>
            Boolean(
              h.compareDocumentPosition(el) & Node.DOCUMENT_POSITION_FOLLOWING,
            ) &&
            h.getBoundingClientRect().bottom <= el.getBoundingClientRect().top,
        ),
    ),
  ).toEqual([true, true, true, true]);
  await expect(
    page.locator('[data-zfb-island="EngineRoutePreviewTokenPanelBootstrap"]'),
  ).toHaveCount(1);
  await page
    .getByRole("button", { name: "Open component tokens panel" })
    .click();
  await expect(page.getByRole("tabpanel", { name: "Color" })).toBeVisible();
});
