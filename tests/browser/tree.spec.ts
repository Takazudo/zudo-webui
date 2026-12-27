import { test, expect, type Page, type Locator } from "@playwright/test";

async function preview(page: Page, variant = "Pair") {
  await page.goto("/components/preview/?slug=tree&variant=" + variant);
  await expect(page.locator("html")).toHaveAttribute(
    "data-sg-preview-hydrated",
    "1",
  );
  await page.evaluate(() => document.fonts.ready);
  return page.getByRole("navigation").first();
}

test("nested lists, independent link and toggle actions, stable IDs across instances and a deep link", async ({
  page,
}) => {
  const tree = await preview(page, "Pair#guide/bass");
  const other = page.getByRole("navigation").last();
  await expect(tree.locator("[aria-current=page]")).toHaveText("ベースを作る");
  await expect(other.locator("[aria-current=page]")).toHaveText(
    "ADSR と音の輪郭",
  );
  await expect(tree.locator("ul ul ul")).toHaveCount(2);
  await expect(
    page.locator("[role=tree],[role=treeitem],a button,button a,button button"),
  ).toHaveCount(0);
  await expect(tree.locator("svg:not([aria-hidden=true])")).toHaveCount(0);
  const ids = () =>
    page.locator("nav [aria-controls]").evaluateAll((buttons) =>
      buttons.map((button) => {
        const id = button.getAttribute("aria-controls")!;
        return document.getElementById(id) ===
          button.parentElement!.nextElementSibling
          ? id
          : null;
      }),
    );
  const before = await ids();
  expect(before).not.toContain(null);
  expect(new Set(before).size).toBe(6);
  const label = tree.getByRole("link", { name: "音作りの基本" });
  const toggle = tree.getByRole("button", { name: /「音作りの基本」/ });
  await label.press("Enter");
  await expect(label).toHaveAttribute("aria-current", "page");
  await expect(toggle).toHaveAttribute("aria-expanded", "true");
  await page.keyboard.press("Tab");
  await expect(toggle).toBeFocused();
  const url = page.url();
  await page.keyboard.press("Space");
  await expect(toggle).toHaveAttribute("aria-expanded", "false");
  expect(page.url()).toBe(url);
  await expect(label).toHaveAttribute("aria-current", "page");
  await expect(
    other.getByRole("button", { name: /「音作りの基本」/ }),
  ).toHaveAttribute("aria-expanded", "true");
  await toggle.press("Enter");
  expect(await ids()).toEqual(before);
});

test("arrow navigation skips hidden rows and respects a folded current and descendant expansion", async ({
  page,
}) => {
  const tree = await preview(page);
  const root = tree.getByRole("link", { name: "シンセ入門" });
  const basic = tree.getByRole("link", { name: "音作りの基本" });
  const current = tree.locator("[aria-current=page]");
  const folder = tree.getByRole("button", { name: /「シンセ入門」/ });
  await root.press("ArrowRight");
  await expect(basic).toBeFocused();
  await page.keyboard.press("ArrowDown");
  await expect(tree.getByRole("link", { name: "オシレーター" })).toBeFocused();
  await page.keyboard.press("ArrowLeft");
  await expect(basic).toBeFocused();
  await page.keyboard.press("End");
  await expect(tree.getByRole("link", { name: "用語集" })).toBeFocused();
  await page.keyboard.press("ArrowUp");
  const practice = tree.getByRole("link", { name: "実践ガイド" });
  await expect(practice).toBeFocused();
  await practice.press("ArrowRight");
  await expect(practice).toBeFocused();
  await page.keyboard.press("ArrowRight");
  await expect(tree.getByRole("link", { name: "ベースを作る" })).toBeFocused();
  await page.keyboard.press("Home");
  await expect(root).toBeFocused();
  await current.focus();
  await folder.evaluate((button: HTMLButtonElement) => button.click());
  await expect(folder).toBeFocused();
  await expect(folder).toHaveAccessibleName(
    "「シンセ入門」を展開（現在のページを含む）",
  );
  await expect(current).toBeHidden();
  await page.keyboard.press("ArrowRight");
  await expect(current).toBeVisible();
  await expect(tree.getByRole("link", { name: "ベースを作る" })).toBeVisible();
  await page.keyboard.press("ArrowLeft");
  await expect(folder).toHaveAttribute("aria-expanded", "false");
  await expect(tree.getByRole("link")).toHaveCount(1);
});

test("search expansion and folds are temporary, input keys stay native", async ({
  page,
}) => {
  const tree = await preview(page);
  const input = page.getByRole("searchbox").first();
  const basic = tree.getByRole("button", { name: /「音作りの基本」/ });
  const practice = tree.getByRole("button", { name: /「実践ガイド」/ });
  await basic.click();
  await input.fill("ベース");
  await input.press("Home");
  await expect(input).toBeFocused();
  expect(
    await input.evaluate((el: HTMLInputElement) => el.selectionStart),
  ).toBe(0);
  await expect(tree.getByRole("link")).toHaveCount(3);
  await expect(practice).toHaveAttribute("aria-expanded", "true");
  await practice.click();
  await expect(practice).toHaveAttribute("aria-expanded", "false");
  await input.fill("missing");
  await expect(tree.getByRole("status")).toBeVisible();
  await input.fill("ベース");
  await expect(practice).toHaveAttribute("aria-expanded", "true");
  await input.clear();
  await expect(basic).toHaveAttribute("aria-expanded", "false");
  await expect(practice).toHaveAttribute("aria-expanded", "false");
  await expect(tree.locator("[aria-current]")).toBeHidden();
});

async function geometry(tree: Locator, size: number, touch = false) {
  const metrics = await tree.evaluate((root) => {
    const bounds = root.getBoundingClientRect();
    const rtl = getComputedStyle(root).direction === "rtl";
    const marks = Array.from(root.querySelectorAll(".zui-tree-mark"), (el) => {
      const r = el.getBoundingClientRect();
      return [
        r.width,
        r.height,
        rtl ? r.left - bounds.left : bounds.right - r.right,
      ];
    });
    const strokes = Array.from(root.querySelectorAll("ul ul > li"), (li) => {
      const line = getComputedStyle(li, "::before");
      const elbow = getComputedStyle(li, "::after");
      const text = li.querySelector(".zui-tree-text")!;
      const style = getComputedStyle(text);
      const mid =
        parseFloat(style.paddingTop) + parseFloat(style.lineHeight) / 2;
      const last = !li.matches(":has(~ li:not([hidden]))");
      const expected = last ? mid : li.getBoundingClientRect().height;
      return {
        last,
        vertical: line.borderInlineStart,
        horizontal: elbow.borderBlockStart,
        end: Math.abs(parseFloat(line.height) - expected),
        join: Math.abs(parseFloat(elbow.top) - mid),
      };
    });
    return {
      marks,
      strokes,
      overflow: root.scrollWidth - root.clientWidth,
      phantom: getComputedStyle(root.querySelector("li")!, "::before").content,
    };
  });
  expect(metrics.overflow).toBeLessThanOrEqual(1);
  expect(metrics.phantom).toBe("none");
  expect(metrics.marks.length).toBeGreaterThanOrEqual(2);
  for (const [w, h, offset] of metrics.marks) {
    expect(w).toBe(Math.max(size * 1.5, touch ? 44 : 0));
    expect(h).toBe(w);
    expect(Math.abs(offset!)).toBeLessThanOrEqual(1);
  }
  expect(metrics.strokes.some((s) => s.last)).toBe(true);
  expect(metrics.strokes.some((s) => !s.last)).toBe(true);
  for (const s of metrics.strokes) {
    expect(s.vertical).toContain("1px dashed");
    expect(s.horizontal).toContain("1px dashed");
    expect(s.end).toBeLessThanOrEqual(1);
    expect(s.join).toBeLessThanOrEqual(1);
  }
}

for (const size of [16, 20, 24])
  test(
    "wrapped labels and logical guides at " + size + "px",
    async ({ page }) => {
      await page.setViewportSize({ width: 290, height: 844 });
      const tree = await preview(page, "Folders");
      await page
        .locator("html")
        .evaluate((el, size) => (el.style.fontSize = size + "px"), size);
      await expect(tree.locator(".zui-tree-text")).toHaveCount(6);
      await expect(
        tree.getByRole("button", { name: "準備中" }),
      ).not.toHaveAttribute("aria-expanded");
      await expect(tree.locator("[aria-controls]")).toHaveCount(2);
      for (const text of await tree.locator("a .zui-tree-text").all()) {
        expect(
          await text.evaluate((el) => {
            const r = new Range();
            r.selectNodeContents(el);
            return r.getClientRects().length;
          }),
        ).toBeGreaterThan(1);
      }
      await geometry(tree, size);
      await tree.evaluate((el) => el.setAttribute("dir", "rtl"));
      await geometry(tree, size);
    },
  );

test.describe("coarse pointer", () => {
  test.use({ hasTouch: true, viewport: { width: 390, height: 844 } });
  test("44px disclosure, whole-row folder and separate page selection", async ({
    page,
  }) => {
    const tree = await preview(page, "Folders");
    await geometry(tree, 16, true);
    const folder = tree.getByRole("button", { name: /「はじめに」/ });
    await folder.tap({ position: { x: 10, y: 20 } });
    await expect(folder).toHaveAttribute("aria-expanded", "false");
    await folder.tap();
    await tree.getByRole("button", { name: "概要" }).tap();
    await expect(tree.locator("[aria-current]")).toHaveText("概要");
    const pages = await preview(page, "Pages");
    await geometry(pages, 16, true);
    await pages.getByRole("button", { name: /「トップページ」/ }).tap();
    await expect(pages.locator("[aria-current]")).toHaveText("製品一覧");
    await expect(pages.locator("[aria-current]")).toBeHidden();
  });
});
