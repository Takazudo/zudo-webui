import { expect, test, type Page } from "@playwright/test";
async function story(page: Page, slug: string, variant: string) {
  await page.goto("/components/preview/?slug=" + slug + "&variant=" + variant);
  await expect(page.locator(".zui-button").first()).toBeVisible();
}
test("validation persists until corrected, retry preserves the draft and blocks duplicate submissions", async ({
  page,
}) => {
  await story(page, "notice", "Retry");
  const title = page.getByRole("textbox"),
    button = page.locator("form button");
  await button.press("Enter");
  await expect(title).toBeFocused();
  await expect(title).toHaveAttribute("aria-invalid", "true");
  await expect(title).toHaveAccessibleDescription(
    "タイトルを2文字以上で入力してください",
  );
  await title.fill("音 ");
  await expect(page.getByRole("alert")).toHaveCount(1);
  await title.fill("音の立ち上がり");
  await expect(title).not.toHaveAttribute("aria-describedby");
  await expect(title).not.toHaveAttribute("aria-invalid");
  await title.press("Enter");
  await expect(button).toBeDisabled();
  await expect(title).not.toBeEditable();
  await page
    .locator("form")
    .evaluate((form) => (form as HTMLFormElement).requestSubmit());
  await expect(page.getByRole("status")).toHaveText("同期しています…");
  await expect(page.getByRole("alert")).toContainText("保存に失敗");
  await expect(page.getByRole("status")).toHaveCount(0);
  await title.fill("新しい音");
  await expect(page.getByRole("alert")).toHaveCount(1);
  await page.getByRole("button", { name: "再試行" }).click();
  await expect(page.getByRole("status")).toHaveText("変更を保存しました");
  await expect(page.getByRole("alert")).toHaveCount(0);
  await expect(title).toHaveValue("新しい音");
  await expect(button).toBeEnabled();
});
test("semantic symbols, accessible label, busy and disabled, unread zero", async ({
  page,
}) => {
  await story(page, "button", "ActionsDemo");
  await page.getByRole("button", { name: "リンクをコピー" }).click();
  await expect(page.locator("output")).toHaveText("リンクをコピーしました");
  await expect(page.locator("button:disabled")).toHaveCount(2);
  await expect(page.locator(".zui-icon:not([aria-hidden=true])")).toHaveCount(
    0,
  );
  await expect(page.locator("[data-symbol=busy]")).toHaveCSS(
    "animation-name",
    "none",
  );
  await story(page, "notice", "States");
  await expect(page.locator(".zui-unread")).toHaveText("未読3件");
  await page.getByText("すべて既読にする").click();
  await expect(page.locator(".zui-unread")).toHaveCount(0);
  await expect(page.getByRole("alert")).toHaveCount(0);
});
test("fixed confirmation, optional handles and modeless tool", async ({
  page,
}) => {
  for (const [variant, move, resize] of [
    ["Fixed", 0, 0],
    ["Resize", 0, 1],
    ["Maximized", 0, 0],
    ["Tool", 1, 0],
  ] as const) {
    await story(page, "dialog", variant);
    const opener = page.locator(".zui-button").first();
    await opener.press("Enter");
    await expect(page.locator("dialog[open]")).toBeVisible();
    await expect(page.locator("[data-handle=move]")).toHaveCount(move);
    await expect(page.locator("[data-handle=resize]")).toHaveCount(resize);
    if (variant === "Tool") {
      await page.getByText("背景の操作 0").focus();
      await page.keyboard.press("Enter");
      await expect(page.getByText("背景の操作 1")).toBeVisible();
      await page.getByRole("button", { name: "閉じる" }).focus();
    }
    await page.keyboard.press("Escape");
    await expect(page.locator("dialog[open]")).toHaveCount(0);
    await expect(opener).toBeFocused();
  }
});
test("modal scope, nested menu and dialog Escape order", async ({ page }) => {
  await story(page, "dialog", "Flexible");
  const opener = page.getByText("参照画面を開く");
  await opener.press("Enter");
  await expect(page.getByRole("button", { name: "閉じる" })).toBeFocused();
  await page
    .locator("button")
    .first()
    .evaluate((el) => el.focus());
  await expect(opener).not.toBeFocused();
  await page.getByText("表示項目").press("Enter");
  await expect(page.locator(":popover-open")).toHaveCount(1);
  await page.keyboard.press("Escape");
  await expect(page.locator(":popover-open")).toHaveCount(0);
  const details = page.getByText("詳細を開く");
  await details.press("Enter");
  await expect(page.locator("dialog:modal")).toHaveCount(2);
  await page.keyboard.press("Escape");
  await expect(details).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(opener).toBeFocused();
});
test("keyboard steps, physical bounds, pointer capture, cancellation, reset and body scroll", async ({
  page,
}) => {
  await story(page, "dialog", "Flexible");
  await page.getByText("参照画面を開く").click();
  const move = page.getByRole("button", { name: "ダイアログを移動" }),
    size = page.getByRole("button", { name: "ダイアログのサイズを変更" });
  const panel = page.locator("#inspector");
  const box = async () => (await panel.boundingBox())!;
  const start = await box();
  await move.press("ArrowLeft");
  await move.press("Shift+ArrowDown");
  expect(await box()).toEqual({ ...start, x: start.x - 8, y: start.y + 1 });
  await size.press("ArrowRight");
  await size.press("Shift+ArrowUp");
  expect((await box()).width).toBe(start.width + 8);
  expect((await box()).height).toBe(start.height - 1);
  await size.press("Home");
  await expect(panel.locator(":scope > [role=status]")).toContainText("初期化");
  expect(await box()).toEqual(start);
  const grip = (await move.boundingBox())!;
  expect(grip.x + grip.width).toBeLessThan(start.x + start.width / 2);
  expect(grip.y + grip.height).toBeLessThan(start.y + start.height / 2);
  await page.mouse.move(grip.x + 6, grip.y + 6);
  await page.mouse.down();
  await page.mouse.move(0, 0);
  expect(await box()).toMatchObject({ x: 0, y: 0 });
  expect(
    await move.evaluate((el) => {
      if (!el.hasPointerCapture(1)) return false;
      el.dispatchEvent(new PointerEvent("pointercancel", { pointerId: 1 }));
      return !el.hasPointerCapture(1);
    }),
  ).toBe(true);
  await page.mouse.move(500, 300);
  await page.mouse.up();
  expect(await box()).toMatchObject({ x: 0, y: 0 });
  await move.dblclick();
  expect(await box()).toEqual(start);
  const corner = (await size.boundingBox())!;
  expect(corner.x).toBeGreaterThan(start.x + start.width / 2);
  expect(corner.y).toBeGreaterThan(start.y + start.height / 2);
  await page.mouse.move(corner.x + 6, corner.y + 6);
  await page.mouse.down();
  await page.mouse.move(0, 0);
  await page.mouse.up();
  expect(await box()).toMatchObject({ width: 288, height: 192 });
  expect(
    await panel
      .locator(":scope > .zui-dialog-body")
      .evaluate((el) => el.scrollHeight > el.clientHeight),
  ).toBe(true);
  await page.setViewportSize({ width: 610, height: 420 });
  await afterPaint(page);
  let rect = await box();
  expect(rect.x + rect.width).toBeLessThanOrEqual(610);
  expect(rect.y + rect.height).toBeLessThanOrEqual(420);
  for (const [width, height, handles] of [
    [593, 401, 2],
    [592, 401, 0],
    [593, 400, 0],
    [593, 401, 2],
    [390, 844, 0],
  ]) {
    await page.setViewportSize({ width, height });
    await afterPaint(page);
    await expect(page.locator("[data-handle]:visible")).toHaveCount(handles);
    await expect(
      panel.locator(":scope > header [data-close]"),
    ).toBeInViewport();
    if (!handles) {
      rect = await box();
      await panel
        .locator("[data-handle=move]")
        .dispatchEvent("keydown", { key: "ArrowRight" });
      expect(await box()).toEqual(rect);
    }
  }
});

test("coarse targets and a density change inside prose", async ({
  browser,
}) => {
  const page = await browser.newPage({
    hasTouch: true,
    viewport: { width: 390, height: 844 },
  });
  try {
    await story(page, "dialog", "Flexible");
    await page.getByText("参照画面を開く").tap();
    const close = page.getByRole("button", { name: "閉じる" });
    const rect = (await close.boundingBox())!;
    expect(Math.min(rect.width, rect.height)).toBeGreaterThanOrEqual(44);
    await close.tap();
    await story(page, "button", "ActionsDemo");
    for (const root of [16, 20, 24]) {
      await page.evaluate((n) => {
        document.documentElement.style.fontSize = n + "px";
        document.querySelector(".zui-feedback")!.classList.add("zui-prose");
        document.querySelector<HTMLElement>(".zui-buttons")!.dataset.density =
          "compact";
      }, root);
      await expect(page.locator(".zui-button").first()).toHaveCSS(
        "height",
        "44px",
      );
      await expect(page.locator(".zui-button").first()).toHaveCSS(
        "font-size",
        0.875 * root + "px",
      );
    }
  } finally {
    await page.close();
  }
});

async function afterPaint(page: Page) {
  await page.evaluate(
    () =>
      new Promise<void>((resolve) =>
        requestAnimationFrame(() =>
          requestAnimationFrame(() => requestAnimationFrame(() => resolve())),
        ),
      ),
  );
}
for (const [handle, width, height] of [
  ["move", 592, 401],
  ["resize", 593, 400],
] as const) {
  test(
    "locking " + handle + " preserves focus and resets only once",
    async ({ page }) => {
      await page.setViewportSize({ width: 593, height: 401 });
      await story(page, "dialog", "Flexible");
      const open = page.getByText("参照画面を開く");
      await open.press("Enter");
      const grip = page.locator('[data-handle="' + handle + '"]');
      await grip.press("ArrowLeft");
      const status = page.locator("#inspector > [role=status]");
      await expect(status).toContainText("ピクセル");
      await status.evaluate((el) => {
        let updates = 0;
        new MutationObserver((records) => {
          el.dataset.updates = String((updates += records.length));
        }).observe(el, { childList: true, characterData: true, subtree: true });
      });
      await page.setViewportSize({ width, height });
      await afterPaint(page);
      await expect
        .soft(page.getByRole("button", { name: "閉じる" }))
        .toBeFocused();
      await expect.soft(status).toHaveAttribute("data-updates", "1");
      await expect(status).toContainText("初期化");
      await page.keyboard.press("Escape");
      await expect(open).toBeFocused();
      await open.press("Enter");
      await expect(status).toBeEmpty();
    },
  );
}
test("backdrop wheel locks only the modal background, including nested dialogs", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 460 });
  await story(page, "dialog", "Flexible");
  await page.addStyleTag({ content: "body { min-height: 200vh; }" });
  await page.getByText("参照画面を開く").click();
  await expect(page.locator("#inspector")).toBeVisible();
  const wheel = async () => {
    await page.mouse.move(4, 4);
    await page.mouse.wheel(0, 400);
    await afterPaint(page);
    return page.evaluate(() => scrollY);
  };
  const before = await page.evaluate(() => scrollY);
  expect(await wheel()).toBe(before);
  await page.keyboard.press("Escape");
  await expect(page.locator("#inspector")).toBeHidden();
  expect(await wheel()).toBeGreaterThan(before);
  await story(page, "dialog", "Flexible");
  await page.getByText("参照画面を開く").click();
  const body = page.locator("#inspector > .zui-dialog-body");
  await page.getByText("詳細を開く").click();
  await expect(page.locator("html")).toHaveCSS("overflow-y", "hidden");
  await page.keyboard.press("Escape");
  await expect(page.locator("dialog:modal")).toHaveCount(1);
  await expect(page.locator("html")).toHaveCSS("overflow-y", "hidden");
  await body.hover();
  await page.mouse.wheel(0, 250);
  await expect
    .poll(() => body.evaluate((el) => el.scrollTop))
    .toBeGreaterThan(0);
  await page.keyboard.press("Escape");
  await expect(page.locator("html")).not.toHaveCSS("overflow-y", "hidden");
  await story(page, "dialog", "Tool");
  await page.getByText("参照画面を開く").click();
  await expect(page.locator("html")).not.toHaveCSS("overflow-y", "hidden");
});
