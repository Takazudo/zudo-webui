import { expect, test, type Page } from "@playwright/test";
async function start(page: Page) {
  await page.goto("/components/");
  await expect(
    page.getByRole("searchbox", { name: "Search components by name" }),
  ).toBeVisible();
  await expect(page.locator(".zui-route-status")).toHaveCount(1);
  await expect(page.locator("[name=zfb-view-transitions-enabled]")).toHaveCount(
    1,
  );
  await expect(
    page.locator("[name=zfb-view-transitions-fallback]"),
  ).toHaveAttribute("content", "swap");
  await page.evaluate(() => {
    const indicator = document.querySelector<HTMLElement>(".zui-route-status")!;
    indicator.dataset.original = "yes";
    let start = 0;
    document.addEventListener("zfb:before-preparation", () => {
      start = performance.now();
    });
    new MutationObserver(() => {
      if (!indicator.hidden)
        indicator.dataset.delay = String(performance.now() - start);
    }).observe(indicator, { attributes: true, attributeFilter: ["hidden"] });
  });
}
// Hold the real request and the native swap independently. The page clock
// controls the indicator, independent of the runner and compositor load.
for (const delay of [80, 300])
  test("loading indicator at " + delay + "ms", async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "no-preference" });
    await start(page);
    const data = await (await page.request.get("/components/motion/")).text();
    const response = Promise.withResolvers<void>();
    await page.route(/\/components\/motion\/?$/, async (route) => {
      await response.promise;
      await route.fulfill({ body: data, contentType: "text/html" });
    });
    const time = new Date("2026-01-01T00:00:00Z");
    await page.clock.install({ time });
    await page.clock.pauseAt(new Date(time.getTime() + 1000));
    const requested = page.waitForRequest(/\/components\/motion\/?$/);
    await page.evaluate(() => {
      const indicator =
        document.querySelector<HTMLElement>(".zui-route-status")!;
      const gate = new Promise<void>((resolve) =>
        document.addEventListener("test:swap", () => resolve(), { once: true }),
      );
      const transition = document.startViewTransition.bind(document);
      document.startViewTransition = (callback) =>
        transition(async () => {
          await gate;
          if (typeof callback === "function") await callback();
        });
      const start = performance.now();
      document.addEventListener(
        "zfb:after-preparation",
        () => (indicator.dataset.loaded = String(performance.now() - start)),
        { once: true },
      );
      document
        .querySelector<HTMLAnchorElement>('main a[href="/components/motion"]')!
        .click();
    });
    await requested;
    const status = page.locator(".zui-route-status");
    await page.clock.runFor(Math.min(delay, 119));
    await expect(status).toBeHidden();
    await expect(status).not.toHaveAttribute("data-delay");
    if (delay === 300) {
      await page.clock.runFor(1);
      await expect(status).toBeVisible();
      await expect(status).toHaveAttribute("data-delay", "120");
      await page.clock.runFor(180);
      await expect(status).toBeVisible();
    }
    response.resolve();
    await expect(status).toHaveAttribute("data-loaded", String(delay));
    // A delayed native swap must never start or prolong loading after preparation.
    await page.clock.runFor(150);
    await expect(status).toBeHidden();
    expect(await status.getAttribute("data-delay")).toBe(
      delay === 80 ? null : "120",
    );
    await page.evaluate(() => document.dispatchEvent(new Event("test:swap")));
    await expect(page.locator("main")).toContainText("Motion");
    await expect(status).toHaveAttribute("data-original", "yes");
    await expect(status).toBeHidden();
    await expect(page.locator("main")).toBeFocused();
    // The real host replaces the full shell. Exercise the narrow-swap
    // animation class on the same compiled stylesheet.
    await page.locator("main").evaluate((el) => el.classList.add("zui-arrive"));
    await expect(page.locator("main")).toHaveCSS("animation-duration", "0.3s");
    await expect(page.locator("main")).toHaveCSS(
      "animation-timing-function",
      "ease-out",
    );
  });

test("real clock observes loading at 150ms while the response is outstanding", async ({
  page,
}) => {
  await start(page);
  const response = Promise.withResolvers<void>();
  await page.route(/\/components\/motion\/?$/, async (route) => {
    await response.promise;
    await route.continue();
  });
  const requested = page.waitForRequest(/\/components\/motion\/?$/);
  const sample = page.evaluate(
    () =>
      new Promise<{ at: number; onset: number; visible: boolean }>(
        (resolve) => {
          document.addEventListener(
            "zfb:before-preparation",
            () => {
              const start = performance.now();
              setTimeout(
                () =>
                  resolve({
                    at: performance.now() - start,
                    onset: Number(
                      document.querySelector<HTMLElement>(".zui-route-status")!
                        .dataset.delay,
                    ),
                    visible:
                      !!document.querySelector<HTMLElement>(
                        ".zui-route-status",
                      )!.offsetWidth,
                  }),
                150,
              );
            },
            { once: true },
          );
          document
            .querySelector<HTMLAnchorElement>(
              'main a[href="/components/motion"]',
            )!
            .click();
        },
      ),
  );
  await requested;
  const measured = await sample;
  console.log("150ms real-clock loading sample", measured);
  response.resolve();
  expect(measured.visible).toBe(true);
  expect(measured.onset).toBeGreaterThanOrEqual(119);
  expect(measured.onset).toBeLessThanOrEqual(measured.at);
  await expect(page.locator("main")).toContainText("Motion");
  await expect(page.locator(".zui-route-status")).toBeHidden();
});

test("official examples are linked from the built Motion reference", async ({
  page,
}) => {
  await page.goto("/components/motion/");
  for (const href of [
    "https://zfb.zudolab.dev/ja/docs/recipes/page-transitions/",
    "https://github.com/Takazudo/zfb-example-page-transition",
    "https://zfb-example-page-transition.zudolab.dev/",
    "/docs/development/page-transitions/",
  ])
    await expect(page.locator('main a[href="' + href + '"]')).toBeVisible();
  await page.goto("/components/preview/?slug=motion&variant=Navigation");
  await expect(page.getByRole("link", { name: /公式デモ/ })).toHaveAttribute(
    "href",
    "https://zfb-example-page-transition.zudolab.dev/",
  );
});

for (const native of [true, false])
  test(
    "host history, reduced motion and fragment focus with native transitions " +
      native,
    async ({ page }) => {
      if (!native)
        await page.addInitScript(() =>
          Object.defineProperty(document, "startViewTransition", {
            value: undefined,
          }),
        );
      await start(page);
      // The locator is resolved again for Enter after the fragment is added.
      const link = page.locator("main").getByRole("link", { name: /^Motion/ });
      await expect(link).toHaveAttribute("href", "/components/motion");
      const fragment = "ページ遷移を確認する";
      await link.evaluate(
        (a, fragment) =>
          a.setAttribute("href", "/components/motion/#" + fragment),
        fragment,
      );
      await link.press("Enter");
      await expect(page.locator("#" + fragment)).toBeFocused();
      await expect(page.locator(".zui-route-status")).toHaveAttribute(
        "data-original",
        "yes",
      );
      await page
        .locator("main")
        .evaluate((el) => el.classList.add("zui-arrive"));
      await expect(page.locator("main")).toHaveCSS("animation-name", "none");
      await page.goBack();
      await expect(page).toHaveURL("/components/");
      await expect(page.locator("main")).toBeFocused();
      await page.goForward();
      await expect(page.locator("#" + fragment)).toBeFocused();
      await expect(page.locator(".zui-route-status")).toHaveCount(1);
      await expect(page.locator(".zui-route-status")).toBeHidden();
    },
  );

test("a superseded request cannot replace the destination or leave it busy", async ({
  page,
}) => {
  await start(page);
  const gate = Promise.withResolvers<void>();
  await page.route(/\/components\/motion\/?$/, async (route) => {
    await gate.promise;
    await route.continue();
  });
  await page.locator('main a[href="/components/motion"]').click();
  await expect(page.locator(".zui-route-status")).toBeVisible();
  await page.locator('main a[href="/components/tree"]').click();
  await expect(page).toHaveURL(/\/components\/tree\/?$/);
  gate.resolve();
  await expect(page.locator("main")).toBeFocused();
  await expect(page.locator(".zui-route-status")).toHaveCount(1);
  await expect(page.locator(".zui-route-status")).toBeHidden();
  await expect(page.locator("main h1")).toHaveText("Tree");
});
