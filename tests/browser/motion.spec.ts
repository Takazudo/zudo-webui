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
for (const delay of [80, 300])
  test("loading indicator at " + delay + "ms", async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "no-preference" });
    await start(page);
    const data = await (await page.request.get("/recipes/release/")).text();
    await page.route("**/recipes/release/", async (route) => {
      await new Promise((resolve) => setTimeout(resolve, delay));
      await route.fulfill({ body: data, contentType: "text/html" });
    });
    await page.getByText("次の記事へ").click();
    await expect(page.locator("main")).toContainText("Release と音の余韻");
    const nav = page.locator("nav");
    await expect(nav).toHaveAttribute("data-original", "yes");
    const elapsed = await nav.getAttribute("data-delay");
    console.log({ delay, elapsed });
    if (delay === 80) expect(elapsed).toBeNull();
    else expect(Number(elapsed)).toBeGreaterThanOrEqual(119);
    await expect(page.locator("#route-status")).toBeHidden();
    await expect(page.locator("main")).toBeFocused();
    await expect(page.locator("main")).toHaveCSS("animation-duration", "0.3s");
    await expect(page.locator("main")).toHaveCSS(
      "animation-timing-function",
      "ease-out",
    );
  });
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
  await expect(page.getByRole("alert")).toContainText(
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
