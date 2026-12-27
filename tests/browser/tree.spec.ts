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

async function expectAlignedChevrons(tree: Locator) {
  const centers = await tree
    .locator(".zui-tree-mark svg:visible")
    .evaluateAll((icons) =>
      icons.map((icon) => {
        const rect = icon.getBoundingClientRect();
        return rect.left + rect.width / 2;
      }),
    );
  expect(centers.length).toBeGreaterThan(1);
  expect(Math.max(...centers) - Math.min(...centers)).toBeLessThanOrEqual(1);
}

for (const size of [16, 20, 24]) {
  test(
    "folded-current emphasis does not move the SVG at " + size + "px",
    async ({ page }) => {
      const tree = await preview(page);
      await page
        .locator("html")
        .evaluate((el, n) => (el.style.fontSize = n + "px"), size);
      const toggle = tree.getByRole("button", { name: /「音作りの基本」/ });
      await toggle.click();
      await expect(toggle).toHaveAttribute("data-contains-current", "");
      await expectAlignedChevrons(tree);
      await tree.evaluate((el) => el.setAttribute("dir", "rtl"));
      await expectAlignedChevrons(tree);
    },
  );
}

test.describe("narrow coarse rails", () => {
  // The 390×844 device has a 195×422 CSS viewport at 200% browser zoom.
  test.use({ hasTouch: true, viewport: { width: 195, height: 422 } });
  for (const embedded of [true, false]) {
    test(
      embedded ? "embedded catalog frame" : "standalone preview",
      async ({ page }) => {
        if (embedded) await page.goto("/components/tree/");
        else await preview(page);
        const surface = embedded ? page.frameLocator("iframe").first() : page;
        const html = surface.locator("html");
        await expect(html).toHaveAttribute("data-sg-preview-hydrated", "1");
        for (const size of [16, 20, 24]) {
          await html.evaluate(async (el, size) => {
            el.style.fontSize = size + "px";
            await document.fonts.ready;
          }, size);
          const tree = surface.locator(".zui-tree").first();
          const toggle = tree.getByRole("button", { name: /「音作りの基本」/ });
          const link = tree.getByRole("link", { name: "音作りの基本" });
          const text = link.locator(".zui-tree-text");
          const metrics = await tree.evaluate((el) => {
            const bounds = el.getBoundingClientRect();
            const rows = [...el.querySelectorAll(".zui-tree-row")].filter(
              (row) => row.getClientRects().length,
            );
            return {
              overflow: Math.max(
                el.scrollWidth - el.clientWidth,
                document.documentElement.scrollWidth -
                  document.documentElement.clientWidth,
              ),
              hits: rows.flatMap((row) =>
                Array.from(row.children, (child) => {
                  const r = child.getBoundingClientRect();
                  return [
                    r.width,
                    r.height,
                    r.left - bounds.left,
                    bounds.right - r.right,
                  ];
                }),
              ),
              labels: rows.map(
                (row) =>
                  row.querySelector(".zui-tree-text")!.getBoundingClientRect()
                    .width,
              ),
            };
          });
          expect(metrics.overflow).toBe(0);
          expect(Math.min(...metrics.labels)).toBeGreaterThanOrEqual(
            0.875 * size,
          );
          for (const [w, h, start, end] of metrics.hits) {
            expect(Math.min(w!, h!)).toBeGreaterThanOrEqual(44);
            expect(Math.min(start!, end!)).toBeGreaterThanOrEqual(-1);
          }
          // Tap the actual first glyph. A zero-width span can paint over its
          // sibling button even if measuring only the outer row reports no overflow.
          const position = await text.evaluate((el) => {
            const range = new Range();
            range.setStart(el.firstChild!, 0);
            range.setEnd(el.firstChild!, 1);
            const glyph = range.getBoundingClientRect(),
              bounds = el.getBoundingClientRect();
            return {
              x: glyph.left - bounds.left + glyph.width / 2,
              y: glyph.top - bounds.top + glyph.height / 2,
            };
          });
          await text.tap({ position });
          await expect(link).toHaveAttribute("aria-current", "page");
          await expect(toggle).toHaveAttribute("aria-expanded", "true");
          await tree.getByRole("link", { name: "ADSR と音の輪郭" }).tap();
          await toggle.tap();
          await expect(toggle).toHaveAttribute("data-contains-current", "");
          await expect(tree.locator("[aria-current]")).toHaveText(
            "ADSR と音の輪郭",
          );
          await expectAlignedChevrons(tree);
          await toggle.tap();
        }
        expect(
          await page.evaluate(
            () => document.documentElement.scrollWidth - innerWidth,
          ),
        ).toBe(0);
      },
    );
  }
});

test("a 49px folder rail retains one whole-row button and first-line guides", async ({
  browser,
}) => {
  const page = await browser.newPage({
    hasTouch: true,
    viewport: { width: 195, height: 422 },
    locale: "ja",
    reducedMotion: "reduce",
  });
  try {
    const tree = await preview(page, "Folders");
    await page.locator("html").evaluate((el) => (el.style.fontSize = "24px"));
    await page
      .locator(".zui-tree-example")
      .evaluate((el) => (el.style.inlineSize = "49px"));
    for (const dir of ["ltr", "rtl"]) {
      await tree.evaluate((el, dir) => el.setAttribute("dir", dir), dir);
      await geometry(tree, 24, true);
      const root = tree.getByRole("button", { name: /「はじめに」/ });
      await expect(root).toHaveCSS("width", "49px");
      await root.locator(".zui-tree-mark").tap();
      await expect(root).toHaveAttribute("aria-expanded", "false");
      await root.locator(".zui-tree-text").tap();
      await expect(root).toHaveAttribute("aria-expanded", "true");
    }
  } finally {
    await page.close();
  }
});

// A focused element in the preview can still be behind the catalog header.
// Check the control inside its document and the frame in the outer viewport.
async function expectExposed(control: Locator) {
  await expect(control).toBeFocused();
  await expect
    .poll(
      () =>
        control.evaluate((el) => {
          const frame = window.frameElement!;
          const box = frame.getBoundingClientRect();
          const rect = el.getBoundingClientRect();
          const header = parent.document
            .querySelector("[data-header]")!
            .getBoundingClientRect();
          const x = rect.left + rect.width / 2;
          const y = rect.top + rect.height / 2;
          const top = box.top + frame.clientTop + rect.top;
          return {
            focus:
              el.matches(":focus-visible") &&
              getComputedStyle(el).outlineStyle !== "none",
            clear:
              top >= header.bottom && top + rect.height <= parent.innerHeight,
            control: el.contains(document.elementFromPoint(x, y)),
            frame: [1, rect.height / 2, rect.height - 1].every(
              (offset) =>
                parent.document.elementFromPoint(
                  box.left + frame.clientLeft + x,
                  top + offset,
                ) === frame,
            ),
          };
        }),
      { timeout: 1800 },
    )
    .toEqual({ focus: true, clear: true, control: true, frame: true });
}

for (const [width, size] of [
  [1440, 16],
  [390, 16],
  [195, 16],
  [390, 24],
] as const) {
  test.describe(
    "embedded keyboard focus at " + width + " and root " + size,
    () => {
      const viewport = {
        width,
        height: width === 1440 ? 900 : width === 390 ? 844 : 422,
      };
      test.use({ viewport, hasTouch: width !== 1440 });
      test("selection, repeated activation and disclosure stay exposed across resize", async ({
        page,
      }) => {
        await page.goto("/components/tree/");
        const frame = page.frameLocator("iframe").first();
        await expect(frame.locator("html")).toHaveAttribute(
          "data-sg-preview-hydrated",
          "1",
        );
        for (const surface of [page, frame]) {
          await surface.locator("html").evaluate(async (html, size) => {
            html.style.fontSize = size + "px";
            await document.fonts.ready;
          }, size);
        }
        const tree = frame.locator("nav").first();
        const link = tree.getByRole("link", { name: "音作りの基本" });
        const toggle = tree.getByRole("button", { name: /「音作りの基本」/ });
        await tree.getByRole("link", { name: "シンセ入門" }).focus();
        await page.keyboard.press("ArrowDown");
        await expectExposed(link);
        for (let i = 0; i < 2; i++) {
          await page.keyboard.press("Enter");
          await expect(link).toHaveAttribute("aria-current", "page");
          expect(await link.evaluate(() => location.hash)).toBe(
            "#guide/basics",
          );
          await expectExposed(link);
        }
        await page.keyboard.press("Tab");
        await expectExposed(toggle);
        await page.setViewportSize(
          width === 1440
            ? { width: 390, height: 844 }
            : { width: 1440, height: 900 },
        );
        await expectExposed(toggle);
        await page.setViewportSize(viewport);
        await expectExposed(toggle);
        await page.keyboard.press("Space");
        await expect(toggle).toHaveAttribute("aria-expanded", "false");
        await expectExposed(toggle);
        await page.keyboard.press("Shift+Tab");
        await expectExposed(link);
        await page.keyboard.press("ArrowDown");
        await expectExposed(tree.getByRole("link", { name: "実践ガイド" }));
        await page.keyboard.press("Enter");
        await page.goBack();
        await expect(link).toHaveAttribute("aria-current", "page");
      });
    },
  );
}
