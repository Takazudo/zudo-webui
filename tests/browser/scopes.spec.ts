import { execFileSync } from "node:child_process";
import { expect, test } from "@playwright/test";

test("compiled Wind spacing follows the nearest density in either direction", async ({
  page,
}, info) => {
  const path = info.outputPath("wind.css");
  execFileSync("pnpm", [
    "exec",
    "zfb",
    "css",
    "--config",
    "zfb.config.ts",
    "--project-root",
    ".",
    "--input",
    "src/styles/public.css",
    "--output",
    path,
    "--no-auto-source",
    "--source",
    "tests/fixtures/wind-density.tsx",
  ]);
  await page.setContent(`<!doctype html><section>
    <div class="gap-ui-item p-ui-inset"><div class="gap-ui-group">密度</div></div>
  </section>`);
  await page.addStyleTag({ path });
  for (const root of [16, 20, 24]) {
    for (const compact of [true, false]) {
      const actual = await page.evaluate(
        ({ root, compact }) => {
          const html = document.documentElement;
          html.style.fontSize = root + "px";
          html.dataset.density = compact ? "standard" : "compact";
          document.querySelector("section")!.dataset.density = compact
            ? "compact"
            : "standard";
          const target = document.querySelector(".gap-ui-item")!;
          return [
            getComputedStyle(target).gap,
            getComputedStyle(target.firstElementChild!).gap,
            getComputedStyle(target).padding,
          ];
        },
        { root, compact },
      );
      const expected = compact ? [0.25, 0.5, 0.75] : [0.375, 0.75, 1];
      expect.soft(actual).toEqual(expected.map((n) => n * root + "px"));
    }
  }
});

test.use({ viewport: { width: 390, height: 844 }, hasTouch: true });
test("standalone sample fits without a consumer reset", async ({ page }) => {
  await page.goto("/components/preview/?slug=density&variant=Nested");
  const sample = await page.locator(".zui-sample").evaluate((e) => e.outerHTML);
  await page.goto("/zudo-ui.css");
  await page.setContent(
    '<!doctype html><html lang="ja"><head><link rel="stylesheet" href="/zudo-ui.css"></head><body>' +
      sample +
      "</body></html>",
  );
  await expect(page.locator("body")).toHaveCSS("box-sizing", "content-box");
  for (const root of [16, 20, 24])
    for (const density of ["compact", "standard"]) {
      const metrics = await page.evaluate(
        ({ root, density }) => {
          document.documentElement.style.fontSize = root + "px";
          const outer = document.querySelector<HTMLElement>(".zui-sample")!;
          outer.dataset.density = density;
          const rect = outer.getBoundingClientRect();
          return {
            width: document.documentElement.scrollWidth,
            inside: [...outer.querySelectorAll("article,.zui-action")].every(
              (e) => e.getBoundingClientRect().right <= rect.right,
            ),
          };
        },
        { root, density },
      );
      expect.soft(metrics).toEqual({ width: 390, inside: true });
    }
});

test("all catalog, copy and token actions have a 44px touch floor", async ({
  page,
}) => {
  for (const [path, names] of [
    ["/components/", ["Compact", "Large"]],
    ["/components/density/", ["Copy source"]],
    ["/tokens/", ["Preview tokens →"]],
  ] as const) {
    await page.goto(path);
    for (const name of names) {
      const button = page.getByRole("button", { name, exact: true });
      await button.scrollIntoViewIfNeeded();
      const { width, height } = await button.evaluate((e) =>
        e.getBoundingClientRect().toJSON(),
      );
      expect.soft(Math.min(width, height), name).toBeGreaterThanOrEqual(44);
    }
    if (path === "/components/") {
      await page.getByRole("button", { name: "Large", exact: true }).tap();
      await expect(
        page.getByRole("button", { name: "Large", exact: true }),
      ).toHaveAttribute("aria-pressed", "true");
    }
    if (path === "/tokens/") {
      await page.getByRole("button", { name: /^Preview tokens/ }).tap();
      await expect(page.getByRole("tabpanel", { name: "Color" })).toBeVisible();
    }
  }
});

for (const mode of ["light", "dark"] as const) {
  test(
    mode + " workbench labels on the selection surface",
    async ({ page }) => {
      await page.emulateMedia({ colorScheme: mode });
      await page.goto("/components/density/");
      const controls = page.locator(
        ".sg-workbench-toolbar .bg-sg-surface-2 button[aria-pressed=false]:enabled",
      );
      await expect(controls).toHaveCount(6);
      const pairs = await controls.evaluateAll((els) =>
        els.map((el) => [
          getComputedStyle(el).color,
          getComputedStyle(el.parentElement!).backgroundColor,
        ]),
      );
      const expected =
        mode === "light"
          ? ["rgb(67, 65, 62)", "rgb(238, 225, 207)"]
          : ["rgb(209, 207, 202)", "rgb(59, 54, 48)"];
      expect(pairs).toEqual(Array(6).fill(expected));
    },
  );
  test(
    mode + " guide links and filled 404 action use distinct B roles",
    async ({ page }) => {
      await page.emulateMedia({ colorScheme: mode });
      await page.goto("/docs/getting-started/");
      const link = page.locator("article.zd-content a.text-accent").first();
      await expect
        .soft(link)
        .toHaveCSS(
          "color",
          mode === "light" ? "rgb(122, 76, 36)" : "rgb(214, 154, 102)",
        );
      await page.goto("/404.html");
      const back = page.locator(".zd-not-found a.bg-accent");
      await expect
        .soft(back)
        .toHaveCSS(
          "background-color",
          mode === "light" ? "rgb(137, 86, 41)" : "rgb(174, 133, 86)",
        );
      await expect
        .soft(back)
        .toHaveCSS(
          "color",
          mode === "light" ? "rgb(255, 250, 245)" : "rgb(28, 28, 28)",
        );
    },
  );
}

// A 390px-wide display at 200% browser zoom has a 195px CSS viewport.
test.describe("narrow workbench", () => {
  test.use({ viewport: { width: 195, height: 422 }, deviceScaleFactor: 2 });
  test.beforeEach(async ({ page }) => {
    await page.addInitScript(() =>
      document.addEventListener("DOMContentLoaded", () => {
        document.documentElement.style.fontSize = "24px";
      }),
    );
    await page.goto("/components/density/");
    await expect(
      page.frameLocator("iframe").first().locator("html"),
    ).toHaveAttribute("data-sg-preview-hydrated", "1");
    await page.evaluate(() => document.fonts.ready);
  });
  test("Copy keeps its full icon and touch target inside the panel", async ({
    page,
  }) => {
    const copy = page.locator(".sg-copy-btn").first();
    await expect(copy).toBeVisible();
    const box = await copy.evaluate((el) => {
      const rect = el.getBoundingClientRect();
      return {
        width: rect.width,
        height: rect.height,
        right: rect.right,
        icon: el.querySelector("svg")!.getBoundingClientRect().width,
        scroll: document.documentElement.scrollWidth,
      };
    });
    expect.soft(box.scroll).toBe(195);
    expect.soft(box.right).toBeLessThanOrEqual(195);
    expect.soft(box.icon).toBeGreaterThanOrEqual(14);
    expect(Math.min(box.width, box.height)).toBeGreaterThanOrEqual(44);
  });
  test("Density actions fit the narrow preview at the full touch floor", async ({
    page,
  }) => {
    const frame = page.frameLocator("iframe").first();
    const sample = frame.locator(".zui-sample");
    await expect(sample.locator(".zui-action")).toHaveCount(2);
    const bounds = await sample.evaluate(async (el) => {
      await document.fonts.ready;
      return {
        width: innerWidth,
        scroll: document.documentElement.scrollWidth,
        actions: [...el.querySelectorAll(".zui-action")].map((a) =>
          a.getBoundingClientRect().toJSON(),
        ),
      };
    });
    expect(bounds.width).toBeLessThanOrEqual(85);
    expect(bounds.scroll).toBe(bounds.width);
    for (const a of bounds.actions) {
      expect(a.left).toBeGreaterThanOrEqual(0);
      expect(a.right).toBeLessThanOrEqual(bounds.width);
      expect(Math.min(a.width, a.height)).toBeGreaterThanOrEqual(44);
    }
  });
});

test("the standalone and preview sheets define all referenced zui tokens", async ({
  request,
}) => {
  for (const path of ["/zudo-ui.css", "/_zudo-sg/preview.css"]) {
    const css = await (await request.get(path)).text();
    const defined = new Set([...css.matchAll(/(--[\w-]+):/g)].map((m) => m[1]));
    const uses = [...css.matchAll(/var\((--[\w-]+-zui-[\w-]+)/g)].map(
      (m) => m[1],
    );
    expect(uses.length).toBeGreaterThan(100);
    expect(uses.filter((name) => !defined.has(name))).toEqual([]);
  }
});

for (const width of [390, 1440])
  test(
    "Nested controls, long prose and canvas at " + width,
    async ({ browser }) => {
      test.setTimeout(90000);
      const page = await browser.newPage({
        viewport: { width, height: width === 390 ? 844 : 900 },
        hasTouch: width === 390,
        locale: "ja",
        colorScheme: "light",
      });
      try {
        await page.goto("http://127.0.0.1:4398/components/density/");
        const frame = page.frameLocator("iframe").first();
        const sample = frame.locator(".zui-sample");
        const control = page.getByRole("combobox", {
          name: "ツールバーの密度",
        });
        await expect(sample).toHaveAttribute("data-density", "compact");
        for (const mode of ["dark", "light"] as const) {
          await page.emulateMedia({ colorScheme: mode });
          await expect(frame.locator("html")).toHaveAttribute(
            "data-theme",
            mode,
          );
          for (const density of ["standard", "compact"]) {
            await control.selectOption(density);
            await expect(sample).toHaveAttribute("data-density", density);
            for (const root of [16, 20, 24]) {
              const measurements = await sample.evaluate(async (el, root) => {
                document.documentElement.style.fontSize = root + "px";
                await document.fonts.ready;
                const article = el.querySelector("article")!;
                const primary = el.querySelector("nav a")!;
                const nested = article.querySelector("a")!;
                // A drawing with a fixed origin and one grid step on each axis.
                const canvas = document.createElement("div");
                canvas.className = "zui-canvas";
                canvas.style.cssText =
                  "position:relative;width:48px;height:48px";
                canvas.innerHTML =
                  '<i style="position:absolute;inset:var(--size-zui-canvas-unit);"></i>';
                article.append(canvas);
                const results = [1, 1.5].map((scale) => {
                  article.style.setProperty(
                    "--text-zui-prose-body",
                    1.0625 * scale + "rem",
                  );
                  const mark =
                    canvas.firstElementChild!.getBoundingClientRect();
                  const origin = canvas.getBoundingClientRect();
                  return {
                    text: getComputedStyle(article).fontSize,
                    inset: getComputedStyle(el).paddingTop,
                    paragraph: getComputedStyle(article).paddingTop,
                    gap: getComputedStyle(el).gap,
                    item: getComputedStyle(primary.parentElement!).gap,
                    min: [primary, nested].map(
                      (e) => getComputedStyle(e).minHeight,
                    ),
                    height: [primary, nested].map(
                      (e) => e.getBoundingClientRect().height,
                    ),
                    point: [mark.x - origin.x, mark.y - origin.y, mark.width],
                    fits:
                      document.documentElement.scrollWidth <= innerWidth &&
                      primary.getBoundingClientRect().bottom <=
                        article.getBoundingClientRect().top &&
                      nested.getBoundingClientRect().bottom <= origin.top,
                  };
                });
                canvas.remove();
                article.style.removeProperty("--text-zui-prose-body");
                return results;
              }, root);
              const compact = density === "compact";
              for (const [i, m] of measurements.entries()) {
                expect(m).toMatchObject({
                  inset: root * (compact ? 0.75 : 1) + "px",
                  paragraph: root + "px",
                  gap: root * (compact ? 0.5 : 0.75) + "px",
                  item: root * (compact ? 0.25 : 0.375) + "px",
                  min: [compact ? 1.75 : 2.25, 2.25].map(
                    (v) => Math.max(v * root, width === 390 ? 44 : 0) + "px",
                  ),
                  point: [16, 16, 16],
                  fits: true,
                });
                expect(parseFloat(m.text)).toBeCloseTo(
                  root * 1.0625 * (i ? 1.5 : 1),
                  3,
                );
                expect(m.height).toEqual(measurements[0].height);
              }
            }
          }
        }
        for (const w of [879, 880, 881, 1071, 1072, 1073]) {
          await page.setViewportSize({ width: w, height: 900 });
          await expect
            .poll(() =>
              page.evaluate(() => document.documentElement.scrollWidth),
            )
            .toBe(w);
        }
      } finally {
        await page.close();
      }
    },
  );
