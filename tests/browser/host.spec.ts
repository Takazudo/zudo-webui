import { test, expect, type Page } from "@playwright/test";
import { bindPortalScope } from "../../src/config/portal";

const preview = "/components/preview/?slug=density&variant=Nested";
const dark = "rgb(38, 37, 36)",
  light = "rgb(246, 245, 242)";

async function openAppearance(page: Page, activation: "keyboard" | "click") {
  const trigger = page.getByRole("button", {
    name: "外観: システム",
    exact: true,
  });
  await expect(trigger).toBeInViewport();
  await expect(trigger).toBeEnabled();
  if (activation === "keyboard") await trigger.press("Enter");
  else await trigger.click();
  const dialog = page.getByRole("dialog", { name: "外観", exact: true });
  const group = dialog.getByRole("radiogroup", { name: "カラーモード" });
  await expect(group.getByRole("radio", { name: "システム" })).toBeChecked();
  return { trigger, dialog, group };
}

for (const root of [16, 20, 24])
  test("nested UI and prose at " + root + "px", async ({ page }) => {
    await page.goto(preview);
    await page
      .locator("html")
      .evaluate((el, size) => (el.style.fontSize = size + "px"), root);
    await page.evaluate(() => document.fonts.ready);
    const actions = page.locator(".zui-action");
    await expect(actions.first()).toHaveCSS("height", 1.75 * root + "px");
    await expect(actions.last()).toHaveCSS("height", 2.25 * root + "px");
    await expect(actions.last()).toHaveCSS("font-size", 0.875 * root + "px");
    const prose = page.locator(".zui-prose");
    await expect(prose).toHaveCSS("font-size", 1.0625 * root + "px");
    await expect(prose.locator("p").last()).toHaveCSS(
      "margin-top",
      1.0625 * root + "px",
    );
    const sample = page.locator(".zui-sample");
    await sample.evaluate((el) => (el.dataset.density = "standard"));
    await expect(actions.first()).toHaveCSS("height", 2.25 * root + "px");
    await expect(prose).toHaveCSS("font-size", 1.0625 * root + "px");
    await sample.evaluate((el) => (el.dataset.density = "compact"));
    await expect(actions.first()).toHaveCSS("height", 1.75 * root + "px");
    await page
      .locator(".zui-prose")
      .evaluate((el) => (el.dataset.theme = "dark"));
    await expect(prose).toHaveCSS("background-color", dark);
    await expect(actions.last()).toHaveCSS(
      "background-color",
      "rgb(174, 133, 86)",
    );
    await expect(actions.first()).toHaveCSS(
      "background-color",
      "rgb(137, 86, 41)",
    );
  });
test("system changes, explicit priority and reload before first visible frame", async ({
  page,
}) => {
  await page.emulateMedia({ colorScheme: "light" });
  await page.addInitScript(() => {
    const first = () => {
      if (!document.body || !document.body.offsetWidth)
        requestAnimationFrame(first);
      else
        document.documentElement.dataset.first = getComputedStyle(
          document.body,
        ).backgroundColor;
    };
    requestAnimationFrame(first);
  });
  await page.goto("/");
  await expect(page.locator("body")).toHaveCSS("background-color", light);
  await page.emulateMedia({ colorScheme: "dark" });
  await expect(page.locator("body")).toHaveCSS("background-color", dark);
  const { group } = await openAppearance(page, "keyboard");
  const choice = group.getByRole("radio", { name: "ライト", exact: true });
  await choice.click();
  await expect(choice).toBeChecked();
  await expect(page.locator("body")).toHaveCSS("background-color", light);
  await page.emulateMedia({ colorScheme: "light" });
  await page.emulateMedia({ colorScheme: "dark" });
  await page.reload();
  await expect(page.locator("html")).toHaveAttribute("data-first", light);
  await expect(page.locator("body")).toHaveCSS("background-color", light);
  await page.goto(preview);
  await expect(page.locator("html")).toHaveAttribute("data-first", light);
  await expect(page.locator(".zui-prose")).toHaveCSS("background-color", light);
});
test("storage unavailable", async ({ page }) => {
  await page.addInitScript(() =>
    Object.defineProperty(window, "localStorage", {
      get() {
        throw new Error("restricted");
      },
    }),
  );
  await page.goto("/");
  const { group } = await openAppearance(page, "click");
  const choice = group.getByRole("radio", { name: "ダーク", exact: true });
  await choice.click();
  await expect(choice).toBeChecked();
  await expect(page.locator("body")).toHaveCSS("background-color", dark);
});
test("same-origin hydrated SG frame follows host", async ({ page }) => {
  await page.goto("/components/density/");
  const frame = page.frameLocator("iframe").first();
  await expect(frame.locator("html")).toHaveAttribute(
    "data-sg-preview-hydrated",
    "1",
  );
  await expect(frame.locator(".zui-prose")).toHaveCSS(
    "background-color",
    light,
  );
  await page.emulateMedia({ colorScheme: "dark" });
  await expect(frame.locator("html")).toHaveAttribute("data-theme", "dark");
  await expect(frame.locator(".zui-prose")).toHaveCSS("background-color", dark);
  await expect(frame.locator(".zui-action").first()).toHaveCSS(
    "height",
    "28px",
  );
  await page
    .getByRole("button", { name: "Open component tokens panel" })
    .click();
  const panel = page.getByRole("tabpanel", { name: "Color" });
  await expect(panel).toBeVisible();
  await expect(panel).toContainText("--color-zui-primary");
});
test("portalled dialog keeps opener scope, focus and local updates", async ({
  page,
}) => {
  await page.goto(preview);
  await page.addScriptTag({
    content: "window.bindPortalScope=" + bindPortalScope.toString(),
  });
  await page.evaluate(() => {
    const opener = document.querySelector<HTMLElement>(".zui-action")!;
    opener.parentElement!.dataset.theme = "dark";
    const dialog = document.createElement("dialog");
    dialog.setAttribute("aria-label", "表示の確認");
    dialog.innerHTML = '<button class="zui-action">閉じる</button>';
    document.body.append(dialog);
    const clean = (window as any).bindPortalScope(opener, dialog);
    dialog.addEventListener("close", clean);
    opener.focus();
    dialog.showModal();
  });
  const close = page
    .getByRole("dialog", { name: "表示の確認" })
    .getByRole("button");
  await expect(close).toBeFocused();
  await expect(close).toHaveCSS("height", "28px");
  await expect(close).toHaveCSS("background-color", "rgb(174, 133, 86)");
  await page
    .locator(".zui-sample")
    .evaluate((el) => (el.dataset.density = "standard"));
  await expect(close).toHaveCSS("height", "36px");
  await page.keyboard.press("Escape");
  await expect(page.locator(".zui-action").first()).toBeFocused();
});
test("mobile, coarse pointer and long Japanese labels", async ({ browser }) => {
  const page = await browser.newPage({
    hasTouch: true,
    viewport: { width: 390, height: 844 },
    locale: "ja",
  });
  await page.goto("http://127.0.0.1:4398" + preview);
  await page.locator("html").evaluate((el) => (el.style.fontSize = "24px"));
  await page.evaluate(() => document.fonts.ready);
  const first = page.locator(".zui-action").first();
  await expect(first).toHaveCSS("min-height", "44px");
  expect(
    await page
      .locator(".zui-action")
      .last()
      .evaluate((el) => el.getBoundingClientRect().height),
  ).toBeGreaterThan(54);
  for (const width of [320, 390, 720, 879, 880, 881, 1071, 1072, 1073, 1440]) {
    await page.setViewportSize({ width, height: 844 });
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth),
    ).toBeLessThanOrEqual(width);
  }
  await page.close();
});
test("no JS keeps the guide, navigation and sample readable", async ({
  browser,
}) => {
  const page = await browser.newPage({
    javaScriptEnabled: false,
    colorScheme: "dark",
  });
  await page.goto("http://127.0.0.1:4398/");
  await expect(page.locator("main h1")).toHaveText("zudo-webui");
  await expect(page.locator("body")).toHaveCSS("background-color", dark);
  await page.getByRole("link", { name: "使い方から読み始める" }).click();
  await expect(page.locator("article.zd-content p").first()).toHaveCSS(
    "font-size",
    "17px",
  );
  await page.goto("http://127.0.0.1:4398/components/");
  await expect(page.locator(".zui-sample .zui-prose").first()).toHaveCSS(
    "background-color",
    dark,
  );
  await page.close();
});

test("keyboard density control updates only the outer actions", async ({
  page,
}) => {
  await page.goto("/components/density/");
  const control = page.getByRole("combobox", { name: "ツールバーの密度" });
  const actions = page.frameLocator("iframe").first().locator(".zui-action");
  await expect(actions.first()).toHaveCSS("height", "28px");
  await control.press("End");
  await expect(actions.first()).toHaveCSS("height", "36px");
  await control.press("Home");
  await expect(actions.first()).toHaveCSS("height", "28px");
  await expect(actions.last()).toHaveCSS("height", "36px");
});

test("keyboard routes and loaded local fonts", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto("/");
  await page.evaluate(() => document.fonts.ready);
  for (const [family, text] of [
    ["Noto Sans Variable", "Aa"],
    ["Jost Variable", "UI"],
    ["Noto Sans JP Variable", "画面"],
  ]) {
    expect(
      await page.evaluate(
        ([family, text]) =>
          Array.from(document.fonts).some(
            (f) => f.family.includes(family) && f.status === "loaded",
          ) && document.fonts.check('400 1rem "' + family + '"', text),
        [family, text],
      ),
    ).toBeTruthy();
  }
  const link = page
    .locator("header[data-header]")
    .getByRole("link", { name: "コンポーネント", exact: true })
    .filter({ visible: true });
  await link.focus();
  await expect(link).toBeFocused();
  await link.press("Enter");
  await expect(page).toHaveURL(/\/components\/$/);
  await page
    .getByRole("link", { name: /Density/ })
    .first()
    .click();
  await expect(
    page.frameLocator("iframe").first().locator(".zui-prose"),
  ).toBeVisible();
  await page.goto("/tokens/");
  await expect(page.getByText(/用途別の色/).first()).toBeVisible();
  await page.goto("/404.html");
  await expect(page.locator("body")).toContainText("404");
  expect(errors).toEqual([]);
});
test("standalone CSS in a consumer with its own root size and local roles", async ({
  page,
}) => {
  await page.goto("/zudo-ui.css");
  await page.setContent(
    '<html style="font-size:20px"><head><link rel="stylesheet" href="/zudo-ui.css"></head><body><section data-density="compact" data-theme="dark"><div class="zui-canvas"><a class="zui-action">確認</a></div><article class="zui-prose"><section data-density="standard" data-theme="light"><a class="zui-action">確認</a></section></article></section></body></html>',
  );
  const actions = page.locator(".zui-action");
  await expect(actions.first()).toHaveCSS("min-height", "35px");
  await expect(actions.last()).toHaveCSS("min-height", "45px");
  await expect(actions.last()).toHaveCSS(
    "background-color",
    "rgb(137, 86, 41)",
  );
  await expect(page.locator(".zui-prose")).toHaveCSS("font-size", "21.25px");
  await expect(page.locator(".zui-canvas")).toHaveCSS(
    "background-color",
    "rgb(35, 34, 33)",
  );
  await page
    .locator("body > section")
    .evaluate((el) =>
      el.style.setProperty("--color-zui-primary", "rgb(42, 50, 72)"),
    );
  await expect(actions.first()).toHaveCSS(
    "background-color",
    "rgb(42, 50, 72)",
  );
});

test("B chrome keeps square surfaces and local typography", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/");
  await page.getByRole("button", { name: "サイドバーを開く" }).click();
  await expect(page.locator("header aside")).toBeInViewport();
  const { trigger, dialog, group } = await openAppearance(page, "click");
  await expect(dialog).toHaveCSS("border-radius", "0px");
  await expect(group).toHaveCSS("border-radius", "0px");
  await page.keyboard.press("Escape");
  await expect(dialog).toBeHidden();
  await expect(trigger).toBeFocused();
  await page.goto("/docs/getting-started/");
  const heading = page.locator("article.zd-content h1").first();
  await expect(heading).toHaveCSS("font-weight", "400");
  await expect(heading).toHaveCSS("color", "rgb(67, 65, 62)");
  await expect(heading).toHaveCSS("font-size", "26.4px");
  await page.goto("/components/");
  await expect(page.locator(".sg-search-field")).toHaveCSS(
    "border-radius",
    "0px",
  );
  await expect(page.locator(".sg-search-field")).toHaveCSS(
    "border-color",
    "rgb(124, 123, 120)",
  );
  await expect(page.locator(".sg-chip").first()).toHaveCSS(
    "border-radius",
    "0px",
  );
});
