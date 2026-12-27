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
  await page.goto("/");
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
