import { expect, test, type Page } from "@playwright/test";
async function start(page: Page, suffix = "") {
  await page.goto("/recipes/" + suffix);
  await expect(page.locator("#route-status")).toHaveCount(1);
  await expect(page.locator("[name=zfb-view-transitions-enabled]")).toHaveCount(
    1,
  );
  await expect(
    page.locator("[name=zfb-view-transitions-fallback]"),
  ).toHaveAttribute("content", "swap");
  await page.evaluate(() => {
    const nav = document.querySelector("nav")!;
    nav.dataset.original = "yes";
    const indicator = document.querySelector<HTMLElement>("#route-status")!;
    let start = 0;
    document.addEventListener("zfb:before-preparation", () => {
      start = performance.now();
    });
    new MutationObserver(() => {
      if (!indicator.hidden)
        nav.dataset.delay = String(performance.now() - start);
    }).observe(indicator, { attributes: true, attributeFilter: ["hidden"] });
  });
}
// Hold the real request and the native swap independently. The page clock
// controls the indicator, independent of the runner and compositor load.
for (const delay of [80, 300])
  test("loading indicator at " + delay + "ms", async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "no-preference" });
    await start(page);
    const data = await (await page.request.get("/recipes/release/")).text();
    const response = Promise.withResolvers<void>();
    await page.route("**/recipes/release/", async (route) => {
      await response.promise;
      await route.fulfill({ body: data, contentType: "text/html" });
    });
    const time = new Date("2026-01-01T00:00:00Z");
    await page.clock.install({ time });
    await page.clock.pauseAt(new Date(time.getTime() + 1000));
    const requested = page.waitForRequest("**/recipes/release/");
    await page.evaluate(() => {
      const nav = document.querySelector("nav")!;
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
        () => (nav.dataset.loaded = String(performance.now() - start)),
        { once: true },
      );
      document.querySelector<HTMLAnchorElement>("main a")!.click();
    });
    await requested;
    const nav = page.locator("nav");
    const status = page.locator("#route-status");
    await page.clock.runFor(Math.min(delay, 119));
    await expect(status).toBeHidden();
    await expect(nav).not.toHaveAttribute("data-delay");
    if (delay === 300) {
      await page.clock.runFor(1);
      await expect(status).toBeVisible();
      await expect(nav).toHaveAttribute("data-delay", "120");
      await page.clock.runFor(180);
      await expect(status).toBeVisible();
    }
    response.resolve();
    await expect(nav).toHaveAttribute("data-loaded", String(delay));
    // A delayed native swap must never start or prolong loading after preparation.
    await page.clock.runFor(150);
    await expect(status).toBeHidden();
    expect(await nav.getAttribute("data-delay")).toBe(
      delay === 80 ? null : "120",
    );
    await page.evaluate(() => document.dispatchEvent(new Event("test:swap")));
    await expect(page.locator("main")).toContainText("Release と音の余韻");
    await expect(nav).toHaveAttribute("data-original", "yes");
    await expect(status).toBeHidden();
    await expect(page.locator("main")).toBeFocused();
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
  await page.route("**/recipes/release/", async (route) => {
    await response.promise;
    await route.continue();
  });
  const requested = page.waitForRequest("**/recipes/release/");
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
                    onset: Number(document.querySelector("nav")!.dataset.delay),
                    visible:
                      !!document.getElementById("route-status")!.offsetWidth,
                  }),
                150,
              );
            },
            { once: true },
          );
          document.querySelector<HTMLAnchorElement>("main a")!.click();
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
  await expect(page.locator("main")).toContainText("Release と音の余韻");
  await expect(page.locator("#route-status")).toBeHidden();
});

for (const native of [true, false])
  test(
    "503 has one accessible announcement, native transitions " + native,
    async ({ page }) => {
      if (!native)
        await page.addInitScript(() =>
          Object.defineProperty(document, "startViewTransition", {
            value: undefined,
          }),
        );
      await start(page);
      await page.route(
        "**/recipes/release/",
        (r) => r.fulfill({ status: 503, body: "Unavailable" }),
        { times: 1 },
      );
      await page.getByText("次の記事へ").click();
      const error = "記事を読み込めませんでした";
      await expect(page.locator("main .zui-notice")).toContainText(error);
      await expect(page.locator(".zfb-route-announcer")).toHaveText(error);
      await expect(
        page.locator("[role=alert],[aria-live=assertive]"),
      ).toHaveCount(1);
      await expect(page.locator("main [role=status]")).toHaveCount(0);
      await page.getByText("再試行").click();
      await expect(page.locator(".zfb-route-announcer")).toContainText(
        "Release",
      );
      await expect(page.locator("main .zui-notice")).toHaveCount(0);
    },
  );
test("superseded route, retry at failed URL, no stale busy or duplicate handlers", async ({
  page,
}) => {
  await start(page);
  const slow = page.locator("[data-slow]");
  await slow.click();
  await expect(page.locator("#route-status")).toBeVisible();
  await page.route(
    "**/recipes/release/",
    (route) => route.fulfill({ status: 503, body: "Unavailable" }),
    { times: 1 },
  );
  await page.getByText("次の記事へ").click();
  await expect(page.locator("main .zui-notice")).toContainText(
    "記事を読み込めませんでした",
  );
  await expect(page.locator("#route-status")).toBeHidden();
  const count = await page.evaluate(() => history.length);
  await page.getByRole("button", { name: "再試行" }).click();
  await expect(page.locator("main")).toContainText("Release と音の余韻");
  expect(await page.evaluate(() => history.length)).toBe(count);
  for (const label of ["前の記事へ", "次の記事へ", "前の記事へ"]) {
    await page.getByText(label).click();
    await expect(page.locator("main")).toBeFocused();
    await expect(page.locator("#route-status")).toHaveCount(1);
    await expect(page.locator("#route-status")).toBeHidden();
    await expect(page.locator("nav")).toHaveAttribute("data-original", "yes");
  }
  await page.locator("[data-theme-toggle]").click();
  await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
  await expect(page.locator("main")).toHaveCSS("animation-name", "none");
});
test("one entry, rapid choice changes, Back closes and Forward restores", async ({
  page,
}) => {
  await start(page);
  const count = await page.evaluate(() => history.length);
  const opener = page.locator("[data-inspect]");
  await opener.press("Enter");
  await expect(page.getByRole("button", { name: "閉じる" })).toBeFocused();
  for (const name of ["decay", "release", "attack", "release"])
    await page.locator("#stage-" + name).press("Enter");
  expect(await page.evaluate(() => history.length)).toBe(count + 1);
  await page.goBack();
  await expect(opener).toBeFocused();
  await expect(page.locator("dialog")).toBeHidden();
  await page.goForward();
  await expect(page.locator("dialog")).toBeVisible();
  await expect(page.locator("#stage-release")).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  await page.keyboard.press("Escape");
  await expect(opener).toBeFocused();
  await expect(page).toHaveURL(/\/recipes\/$/);
});
test("deep link keeps path and query on Escape, no View Transitions", async ({
  page,
}) => {
  await page.addInitScript(() =>
    Object.defineProperty(document, "startViewTransition", {
      value: undefined,
    }),
  );
  await start(page, "?q=2#decay");
  await expect(page.locator("#stage-decay")).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  const count = await page.evaluate(() => history.length);
  await page.keyboard.press("Escape");
  await expect(page).toHaveURL(/\/recipes\/\?q=2$/);
  expect(await page.evaluate(() => history.length)).toBe(count);
  await page.getByText("次の記事へ").click();
  await expect(page.locator("main")).toBeFocused();
  await expect(page.locator("nav")).toHaveAttribute("data-original", "yes");
  await expect(page.locator("main")).toHaveCSS("animation-name", "none");
});

test("fragment focus after a route swap and full swap when locale or head changes", async ({
  page,
}) => {
  await start(page);
  await page
    .locator("main a")
    .first()
    .evaluate((a) => a.setAttribute("href", "/recipes/release/#chapter"));
  await page.route("**/recipes/release/", async (route) => {
    const response = await route.fetch();
    await route.fulfill({
      response,
      body: (await response.text()).replace("<h1>", '<h1 id="chapter">'),
    });
  });
  await page.getByText("次の記事へ").click();
  await expect(page.locator("#chapter")).toBeFocused();
  await expect(page.locator("nav")).toHaveAttribute("data-original", "yes");
  await page.route("**/recipes/", async (route) => {
    const response = await route.fetch();
    await route.fulfill({
      response,
      body: (await response.text()).replace(
        "</head>",
        '<meta name="version-test" content="other"></head>',
      ),
    });
  });
  await page.getByText("前の記事へ").click();
  await expect(page.locator("meta[name=version-test]")).toHaveCount(1);
  await expect(page.locator("nav")).not.toHaveAttribute("data-original", "yes");
  await page.getByText("図解を開く").click();
  await expect(page.locator("dialog")).toBeVisible();
});
