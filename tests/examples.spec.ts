import { test, expect, type Page } from "@playwright/test";
import { readFile } from "node:fs/promises";

const button = (page: Page, name: string) =>
  page.getByRole("button", { name, exact: true }).first();
const density = (page: Page) => page.getByRole("combobox", { name: "操作" });
async function open(page: Page, app: string) {
  const errors: string[] = [];
  page.on("pageerror", (err) => errors.push(err.message));
  await page.goto("/examples/" + app + "/");
  await expect(page.locator("main")).toHaveAttribute("data-ready", "true");
  await page.evaluate(() => document.fonts.ready);
  expect(errors).toEqual([]);
}
test.use({ viewport: { width: 1440, height: 900 } });
for (const [app, title, repo, story] of [
  ["doc", "zudo-doc-cloud", "zudolab/zudo-doc-cloud", "tree"],
  ["team", "zudo-team-posts", "Takazudo/zudo-team-posts", "notice"],
  ["pattern", "zudo-pgen", "zudolab/zudo-pattern-gen", "button"],
  ["plan", "zudo-website-planner", "Takazudo/zudo-website-planner", "dialog"],
]) {
  test(app + " product identity and links", async ({ page }) => {
    await open(page, app);
    await expect(page).toHaveTitle(title + " ｜ zudo-webui");
    await expect(
      page.getByRole("region", { name: title, exact: true }),
    ).toBeVisible();
    await expect(
      page.getByRole("link", { name: /製品別の作例/ }),
    ).toHaveAttribute("href", "/docs/products/");
    await expect(
      page.getByRole("link", { name: story + " の実例" }),
    ).toHaveAttribute("href", "/components/" + story + "/");
    await expect(
      page.getByRole("link", { name: title + " の実装（GitHub）" }),
    ).toHaveAttribute("href", "https://github.com/" + repo);
    await expect(page.locator("main > footer")).toContainText("サンプルデータ");
    await button(page, "明暗を並べる").press("Enter");
    for (const mode of ["ライト", "ダーク"])
      await expect(
        page.getByRole("region", { name: title + "（" + mode + "）" }),
      ).toBeVisible();
  });
}
for (const app of ["doc", "team"]) {
  test(app + " independent text and UI metrics", async ({ page }) => {
    await open(page, app);
    const prose = page.locator(".zui-prose:visible");
    const save = page.locator(".ex-frame:visible header .zui-button").last();
    for (const root of [16, 20, 24]) {
      await page
        .locator("html")
        .evaluate((el, n) => (el.style.fontSize = n + "px"), root);
      for (const [name, scale] of [
        ["compact", 1.75],
        ["standard", 2.25],
      ] as const) {
        await density(page).selectOption(name);
        await expect(save).toHaveCSS("height", root * scale + "px");
        await expect(save).toHaveCSS("font-size", root * 0.875 + "px");
        if (app === "team") {
          const adjacent = button(page, "保存した記事");
          await expect(adjacent).toHaveCSS(
            "height",
            root * (name === "compact" ? 2 : 2.5) + "px",
          );
          await expect(adjacent).toHaveCSS(
            "margin-top",
            root * (name === "compact" ? 0.25 : 0.375) + "px",
          );
        }
        await expect(prose).toHaveCSS("font-size", root * 1.0625 + "px");
        await expect(prose).toHaveCSS(
          "line-height",
          Number((root * 1.0625 * 1.8).toFixed(3)) + "px",
        );
        await expect(prose.locator("p + p").first()).toHaveCSS(
          "margin-top",
          root * 1.0625 + "px",
        );
        const diagram = prose.locator("figure svg");
        const geometry = () =>
          diagram.evaluate((el) => [
            el.clientWidth,
            el.clientHeight,
            el.getAttribute("viewBox"),
          ]);
        const before = await geometry();
        await page.getByRole("combobox", { name: "本文" }).selectOption("150");
        expect(await geometry()).toEqual(before);
        if (app === "team")
          await expect(button(page, "追加")).toHaveCSS(
            "height",
            root * 2.25 + "px",
          );
        await expect(save).toHaveCSS("height", root * scale + "px");
        await expect(prose).toHaveCSS("font-size", root * 1.59375 + "px");
        await page.getByRole("combobox", { name: "本文" }).selectOption("100");
      }
    }
  });
}
test("Doc keeps drafts by page through failure and retry", async ({ page }) => {
  await open(page, "doc");
  const editor = page.getByLabel("Markdown 本文").first();
  await editor.fill("# 新しい見出し\n\n試作中 <script>");
  await button(page, "失敗を試す").click();
  await expect(page.getByRole("alert")).toContainText("保存に失敗");
  await expect(page.getByRole("alert")).not.toHaveAttribute(
    "data-zui-notice-kind",
  );
  const group = page.getByRole("link", { name: "音作りの基本", exact: true });
  const toggle = page.getByRole("button", { name: /「音作りの基本」を/ });
  await toggle.press("Space");
  await expect(editor).toHaveValue(/新しい見出し/);
  await group.press("Enter");
  await expect(toggle).toHaveAttribute("aria-expanded", "false");
  await expect(editor).toHaveValue(/音作りの基本/);
  await toggle.press("Enter");
  await button(page, "フィルター").press("Enter");
  await expect(editor).toHaveValue(/フィルター/);
  await button(page, "ADSR と音の輪郭").press("Enter");
  await expect(editor).toHaveValue("# 新しい見出し\n\n試作中 <script>");
  await expect(page.getByRole("alert")).toContainText("保存に失敗");
  await button(page, "再試行").click();
  await expect(
    page.getByText("このページを保存しました。").first(),
  ).toBeVisible();
  await density(page).selectOption("standard");
  await button(page, "明暗を並べる").click();
  await expect(page.locator(".ex-edit textarea:visible")).toHaveCount(2);
  await expect(page.locator(".ex-edit textarea").last()).toHaveValue(
    "# 新しい見出し\n\n試作中 <script>",
  );
  await button(page, "プレビュー").click();
  await expect(page.locator(".ex-edit:visible")).toHaveCount(0);
  await expect(page.locator(".ex-preview article").last()).toContainText(
    "試作中 <script>",
  );
  await button(page, "編集").click();
  await expect(editor).toBeVisible();
  await button(page, "分割").click();
  await expect(page.locator(".ex-preview:visible")).toHaveCount(2);
});
test("fields and list rows stay square while actions retain their radius", async ({
  page,
}) => {
  await open(page, "doc");
  await expect(page.getByLabel("Markdown 本文").first()).toHaveCSS(
    "border-radius",
    "0px",
  );
  await expect(button(page, "編集")).toHaveCSS("border-radius", "4px");
  await open(page, "team");
  await expect(page.getByRole("searchbox")).toHaveCSS("border-radius", "0px");
  await expect(button(page, "書くときと読むときの余白")).toHaveCSS(
    "border-radius",
    "0px",
  );
  await expect(button(page, "記事を保存")).toHaveCSS("border-radius", "4px");
});

test("added comments follow prose scale while replies retain standard density", async ({
  page,
}) => {
  await open(page, "team");
  await page.getByLabel("コメントを書く").first().fill("録音を聴きました。");
  await button(page, "追加").click();
  const comments = page.locator(".ex-comments:visible > p");
  await expect(comments).toHaveCount(2);
  for (const [scale, size] of [
    ["100", "17px"],
    ["150", "25.5px"],
  ]) {
    await page.getByRole("combobox", { name: "本文" }).selectOption(scale);
    for (const mode of ["standard", "compact"]) {
      await density(page).selectOption(mode);
      for (const paragraph of [
        comments.first(),
        comments.last(),
        page.locator("article:visible > p + p").first(),
      ]) {
        await expect(paragraph).toHaveCSS("font-size", size);
        await expect(paragraph).toHaveCSS("margin-block-start", size);
      }
      await expect(page.locator(".ex-reply:visible")).toHaveCSS(
        "margin-block-start",
        "12px",
      );
      await expect(button(page, "追加")).toHaveCSS("height", "36px");
      await expect(button(page, "記事を保存")).toHaveCSS(
        "height",
        mode === "compact" ? "28px" : "36px",
      );
    }
  }
});

test("Team comments, validation, bookmarks and empty filter", async ({
  page,
}) => {
  await open(page, "team");
  await expect(page.locator("article h1").first()).toHaveCSS(
    "font-weight",
    "400",
  );
  const search = page.getByRole("searchbox", { name: "記事を検索" });
  await search.fill("存在しない記事");
  await expect(
    page.getByText("該当する記事がありません。").first(),
  ).toBeVisible();
  await search.clear();
  await button(page, "追加").press("Enter");
  await expect(page.getByRole("alert")).toHaveAttribute(
    "data-zui-notice-kind",
    "input-error",
  );
  await expect(page.getByLabel("コメントを書く").first()).toBeFocused();
  await expect(
    page.getByLabel("コメントを書く").first(),
  ).toHaveAccessibleDescription("コメントを入力してください。");
  await expect(
    page.getByText("コメントを入力してください。").first(),
  ).toBeVisible();
  const reply = page.getByLabel("コメントを書く").first();
  await reply.fill("録音を聞きました");
  await expect(reply).not.toHaveAttribute("aria-describedby");
  await expect(page.getByRole("alert")).toHaveCount(0);
  await button(page, "追加").click();
  await button(page, "記事を保存").click();
  await density(page).selectOption("standard");
  await button(page, "明暗を並べる").click();
  await expect(page.locator(".ex-comments:visible p").last()).toContainText(
    "録音を聞きました",
  );
  await button(page, "明暗を並べる").click();
  await button(page, "保存した記事").click();
  await button(page, "保存を解除").click();
  await button(page, "書くときと読むときの余白").click();
  await button(page, "保存を解除").click();
  await expect(
    page.getByText("保存した記事はありません。").first(),
  ).toBeVisible();
});
test("Pattern rejects empty seed, exports identical artwork in both themes", async ({
  page,
}) => {
  await open(page, "pattern");
  const seed = page.getByLabel("シード").first();
  await seed.fill("");
  await expect(button(page, "SVG 書き出し")).toBeDisabled();
  await expect(seed).toHaveAttribute("aria-invalid", "true");
  await expect(page.getByText(/整数を入力/).first()).toBeVisible();
  await seed.pressSequentially("abc");
  await expect(seed).toBeFocused();
  await expect(seed).toHaveAccessibleDescription(/整数を入力/);
  await expect(page.locator(".zui-notice:visible")).toHaveAttribute(
    "data-zui-notice-kind",
    "input-error",
  );
  await seed.fill("398");
  await expect(seed).not.toHaveAttribute("aria-describedby");
  await expect(page.locator(".zui-notice:visible")).toHaveCount(0);
  await button(page, "市松").click();
  await button(page, "藍染").click();
  async function download(last = false) {
    const wait = page.waitForEvent("download");
    await page
      .getByRole("button", { name: "SVG 書き出し" })
      .nth(last ? 1 : 0)
      .click();
    return readFile(await (await wait).path(), "utf8");
  }
  const artwork = page.locator(".ex-art:visible svg");
  const dimensions = () =>
    artwork.evaluate((el) => [el.clientWidth, el.clientHeight]);
  const size = await dimensions();
  const bytes = await download();
  expect(bytes).toContain('width="1200" height="800"');
  await density(page).selectOption("standard");
  await page.emulateMedia({ colorScheme: "dark" });
  expect(await dimensions()).toEqual(size);
  expect(await download()).toBe(bytes);
  await button(page, "明暗を並べる").click();
  await button(page, "拡大").click();
  expect(await download(true)).toBe(bytes);
  await button(page, "再生成").click();
  expect(await download()).not.toBe(bytes);
});
test("Planner geometry, isolated zoom, shared selection and keyboard tool", async ({
  page,
}) => {
  await open(page, "plan");
  const nodes = page.locator(".ex-frame").first().locator(".ex-node");
  const positions = () =>
    nodes.evaluateAll((list) =>
      list
        .filter((n): n is HTMLElement => n instanceof HTMLElement)
        .map((n) => [n.offsetLeft, n.offsetTop, n.offsetWidth, n.offsetHeight]),
    );
  const initial = await positions();
  await page.getByRole("link", { name: "サポート", exact: true }).click();
  await expect(nodes.nth(3)).toHaveAttribute("aria-pressed", "true");
  await nodes.nth(5).click();
  await expect(page.locator(".zui-tree:visible [aria-current]")).toHaveText(
    "アクセサリー",
  );
  await page.getByLabel("説明").first().fill("長い説明".repeat(40));
  await density(page).selectOption("standard");
  await button(page, "明暗を並べる").click();
  expect(await positions()).toEqual(initial);
  await button(page, "拡大").click();
  await expect(page.locator(".ex-map").last()).toHaveCSS(
    "transform",
    "matrix(1.25, 0, 0, 1.25, 0, 0)",
  );
  expect(await positions()).toEqual(initial);
  await button(page, "詳細ツール").click();
  const tool = page.getByRole("dialog");
  await expect(tool.getByLabel("説明")).toHaveValue("長い説明".repeat(40));
  const size = await tool.boundingBox();
  await button(page, "ダイアログを移動").press("ArrowRight");
  await button(page, "ダイアログのサイズを変更").press("ArrowDown");
  expect((await tool.boundingBox())!.x).toBeGreaterThan(size!.x);
  expect((await tool.boundingBox())!.height).toBeGreaterThan(size!.height);
  await page.keyboard.press("Escape");
  await expect(tool).toBeHidden();
  await expect(button(page, "詳細ツール")).toBeFocused();
  await density(page).selectOption("compact");
  await expect(button(page, "倍率を戻す")).toHaveText("125%");
  expect(await positions()).toEqual(initial);
});

test.describe("narrow panel keyboard flow", () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true });
  for (const app of ["doc", "plan"]) {
    test(
      app + " search restores folds, switching panels keeps state",
      async ({ page }) => {
        await open(page, app);
        const doc = app === "doc";
        const tree = page.locator(".zui-tree:visible");
        if (doc) {
          await button(page, "編集").press("Enter");
          await page.getByLabel("Markdown 本文").first().fill("途中の原稿");
        }
        await button(page, "ページ").press("Enter");
        await expect(page.locator("[data-region=list]:visible")).toBeFocused();
        const toggle = tree.locator(".zui-tree-toggle").nth(1);
        const selected = tree.locator("[aria-current]");
        const label = await selected.textContent();
        const mark = toggle.locator(".zui-tree-mark");
        await expect(mark).toHaveCSS("width", "44px");
        await toggle.press("Space");
        await expect(toggle).toHaveAttribute("aria-expanded", "false");
        await expect(selected).toHaveText(label!);
        const search = page.getByRole("searchbox");
        await search.fill("見つからない");
        await expect(tree.getByRole("status")).toBeVisible();
        await search.fill(doc ? "ADSR" : "モジュール");
        await expect(
          tree.getByText(doc ? "ADSR と音の輪郭" : "モジュール"),
        ).toBeVisible();
        await search.fill("");
        await expect(toggle).toHaveAttribute("aria-expanded", "false");
        await toggle.press("Enter");
        if (!doc) {
          await tree.getByRole("link", { name: "モジュール" }).press("Enter");
          await expect(selected).toHaveText("モジュール");
        }
        await page.keyboard.press("Escape");
        await expect(page.locator("[data-region=work]:visible")).toBeFocused();
        if (doc)
          await expect(page.getByLabel("Markdown 本文").first()).toHaveValue(
            "途中の原稿",
          );
        else
          await expect(
            page.locator(".ex-node[aria-pressed=true]:visible"),
          ).toContainText("モジュール");
      },
    );
  }
  test("Pattern keeps settings across keyboard panel changes", async ({
    page,
  }) => {
    await open(page, "pattern");
    await button(page, "設定").press("Enter");
    const seed = page.getByLabel("シード").first();
    await seed.fill("123");
    await button(page, "藍染").press("Enter");
    await button(page, "図柄").press("Enter");
    await button(page, "市松").press("Enter");
    await page.keyboard.press("Escape");
    await expect(page.locator("[data-region=work]:visible")).toBeFocused();
    await expect(page.locator(".ex-foot:visible")).toContainText("Seed 123");
    await button(page, "設定").press("Enter");
    await expect(seed).toHaveValue("123");
    await expect(button(page, "藍染")).toHaveAttribute("aria-pressed", "true");
  });
  test("Team contents jump opens and focuses article", async ({ page }) => {
    await open(page, "team");
    await button(page, "目次").press("Enter");
    await button(page, "音の通り道").press("Enter");
    await expect(
      page.getByRole("heading", { name: "音の通り道" }),
    ).toBeFocused();
  });
});

for (const app of ["doc", "team", "pattern", "plan"])
  test(
    app + " columns bracket 55em and 67em without page overflow",
    async ({ page }) => {
      await open(page, app);
      for (const root of [16, 20, 24]) {
        await page
          .locator("html")
          .evaluate((el, size) => (el.style.fontSize = size + "px"), root);
        for (const width of [
          390,
          55 * root - 1,
          55 * root + 1,
          67 * root - 1,
          67 * root + 1,
        ]) {
          await page.setViewportSize({ width, height: 844 });
          for (const [region, limit] of [
            ["list", 55],
            ["tools", 67],
          ] as const)
            await expect(
              page.locator('[data-region="' + region + '"]:visible'),
            ).toHaveCount(
              width > limit * root && !(app === "doc" && region === "tools")
                ? 1
                : 0,
            );
          expect(
            await page.evaluate(
              () => document.documentElement.scrollWidth - innerWidth,
            ),
          ).toBe(0);
        }
      }
    },
  );
test("system theme, persisted choice and local comparison", async ({
  page,
}) => {
  await page.emulateMedia({ colorScheme: "dark" });
  await open(page, "doc");
  await expect(page.locator("body")).toHaveCSS(
    "background-color",
    "rgb(38, 37, 36)",
  );
  await page.getByRole("button", { name: /表示設定/ }).press("Enter");
  await page.getByRole("radio", { name: "ライト" }).click();
  await page.reload();
  await expect(page.locator("body")).toHaveCSS(
    "background-color",
    "rgb(246, 245, 242)",
  );
  await button(page, "明暗を並べる").click();
  await expect(page.locator(".ex-frame").first()).toHaveCSS(
    "background-color",
    "rgb(246, 245, 242)",
  );
  await expect(page.locator(".ex-frame").last()).toHaveCSS(
    "background-color",
    "rgb(38, 37, 36)",
  );
});

// Chromium exposes 195 × 422 CSS pixels at 200% on a 390 × 844 screen.
// Exercise the same reflow in the headless shell without changing its profile.
test.describe("zoomed touch layout", () => {
  test.use({ viewport: { width: 195, height: 422 }, hasTouch: true });
  for (const app of ["doc", "team", "pattern", "plan"]) {
    test(
      app + " keeps work usable and primary action exposed",
      async ({ page }) => {
        await open(page, app);
        const frame = page.locator(".ex-frame").first();
        const primary = frame.locator('header [data-tone="primary"]');
        const work = frame.locator('[data-region="work"]');
        for (const root of [16, 20, 24]) {
          await page
            .locator("html")
            .evaluate((el, n) => (el.style.fontSize = n + "px"), root);
          for (const value of ["compact", "standard"]) {
            await density(page).selectOption(value);
            expect((await work.boundingBox())!.height).toBeGreaterThanOrEqual(
              12 * root,
            );
            await primary.evaluate((el) =>
              el.scrollIntoView({ block: "center" }),
            );
            expect(
              await primary.evaluate((el) => {
                const r = el.getBoundingClientRect();
                return el.contains(
                  document.elementFromPoint(
                    r.x + r.width / 2,
                    r.y + r.height / 2,
                  ),
                );
              }),
            ).toBe(true);
            await primary.tap();
            if (app === "plan") {
              await expect(page.getByRole("dialog")).toBeVisible();
              await button(page, "閉じる").tap();
            } else if (app === "team") {
              await expect(primary).toHaveAttribute(
                "aria-pressed",
                String(value === "compact"),
              );
            } else if (app === "doc") {
              await expect(
                frame.getByText("このページを保存しました。"),
              ).toBeVisible();
            }
            await expect(work).toBeVisible();
          }
        }
      },
    );
  }
});

test.describe("shared comparison search", () => {
  test.use({ hasTouch: true });
  for (const [app, term, branch] of [
    ["doc", "ADSR", "音作りの基本"],
    ["plan", "モジュール", "製品一覧"],
  ]) {
    test(
      app + " synchronizes temporary folds in either direction",
      async ({ page }) => {
        await open(page, app);
        await button(page, "明暗を並べる").tap();
        await button(page, "ページ").tap();
        const panes = page.locator(".ex-frame");
        const toggles = panes.getByRole("button", {
          name: new RegExp(branch + "」を"),
        });
        const searches = panes.getByRole("searchbox");
        const leaves = panes
          .locator(".zui-tree-text:visible")
          .filter({ hasText: term });
        async function expanded(open: boolean) {
          for (const toggle of [toggles.first(), toggles.last()])
            await expect(toggle).toHaveAttribute("aria-expanded", String(open));
          await expect(leaves).toHaveCount(open ? 2 : 0);
        }
        await toggles.last().tap();
        await expanded(false);
        await searches.first().fill(term);
        await expect(searches.last()).toHaveValue(term);
        await expanded(true);
        await toggles.first().press("Enter");
        await expanded(false);
        await expect(toggles.first()).toBeFocused();
        await toggles.last().tap();
        await expanded(true);
        await toggles.last().press("Space");
        await expanded(false);
        await searches.last().fill(branch);
        await expanded(true);
        await searches.first().clear();
        await expanded(false);
        await expect(searches.last()).toHaveValue("");
        await toggles.first().press("Enter");
        await expanded(true);
      },
    );
  }
});

async function mirroredMessage(
  page: Page,
  text: string,
  role: "alert" | "status",
) {
  const frames = page.locator(".ex-frame");
  for (const frame of [frames.first(), frames.last()])
    await expect(frame.getByText(text, { exact: true })).toBeVisible();
  await expect(
    frames.first().getByRole(role).filter({ hasText: text }),
  ).toHaveCount(1);
  const live = frames
    .locator('[role="alert"], [role="status"], [aria-live]')
    .filter({ hasText: text });
  expect.soft(await live.count(), text).toBe(1);
}

test("Doc comparison exposes one live region for a failed save and retry", async ({
  page,
}) => {
  await open(page, "doc");
  await button(page, "明暗を並べる").click();
  await page.getByRole("button", { name: "失敗を試す" }).last().press("Enter");
  await mirroredMessage(
    page,
    "保存に失敗しました。入力を残しています。",
    "alert",
  );
  await button(page, "再試行").press("Enter");
  await mirroredMessage(page, "このページを保存しました。", "status");
});

test("Team comparison exposes one live region for validation, submission and empty results", async ({
  page,
}) => {
  await open(page, "team");
  await button(page, "明暗を並べる").click();
  const add = page.getByRole("button", { name: "追加", exact: true }).last();
  const fields = page.getByLabel("コメントを書く");
  await add.press("Enter");
  await expect(fields.last()).toBeFocused();
  const message = "コメントを入力してください。";
  await mirroredMessage(page, message, "alert");
  for (const field of [fields.first(), fields.last()])
    await expect(field).toHaveAccessibleDescription(message);
  await fields.last().fill("録音を聞きました");
  await add.press("Enter");
  await mirroredMessage(page, "コメントを追加しました。", "status");
  await button(page, "記事一覧").click();
  await page
    .getByRole("searchbox", { name: "記事を検索" })
    .last()
    .fill("該当しない条件");
  await mirroredMessage(page, "該当する記事がありません。", "status");
});

test("Pattern comparison exposes one live region and describes both seed inputs", async ({
  page,
}) => {
  await open(page, "pattern");
  await button(page, "明暗を並べる").click();
  await button(page, "設定").click();
  const fields = page.getByLabel("シード");
  await fields.last().fill("abc");
  const message =
    "0〜999999 の整数を入力してください。仮に 0 で表示しています。";
  await mirroredMessage(page, message, "status");
  for (const field of [fields.first(), fields.last()])
    await expect(field).toHaveAccessibleDescription(message);
  await fields.first().fill("398");
  await expect(page.getByText(message, { exact: true })).toHaveCount(0);
});

for (const app of ["doc", "team"]) {
  test(
    app + " keeps header feedback visible while comparing lists",
    async ({ page }) => {
      await page.setViewportSize({ width: 390, height: 844 });
      await open(page, app);
      await button(page, "明暗を並べる").press("Enter");
      const doc = app === "doc";
      const second = page.locator(".ex-frame").last();
      const list = second.locator('[data-region="list"]');
      await second
        .getByRole("button", { name: doc ? "ページ" : "記事一覧", exact: true })
        .press("Enter");
      await expect(list).toBeFocused();
      const action = (name: string) =>
        second.getByRole("button", { name, exact: true });
      const first = doc ? "失敗を試す" : "記事を保存";
      const next = doc ? "再試行" : "保存を解除";
      const message = doc
        ? "保存に失敗しました。入力を残しています。"
        : "記事を保存しました。";
      await action(first).press("Enter");
      await expect(action(doc ? first : next)).toBeFocused();
      await expect(list).toBeVisible();
      await mirroredMessage(page, message, doc ? "alert" : "status");
      await action(next).press("Enter");
      await expect(action(doc ? "保存" : first)).toBeFocused();
      await expect(page.getByText(message, { exact: true })).toHaveCount(0);
      await mirroredMessage(
        page,
        doc ? "このページを保存しました。" : "保存を解除しました。",
        "status",
      );
      await expect(list).toBeVisible();
      await page.keyboard.press("Escape");
      await expect(second.locator('[data-region="work"]')).toBeFocused();
    },
  );
}

for (const [width, height] of [
  [1440, 900],
  [390, 844],
]) {
  test.describe("Team reply at " + width + "px", () => {
    test.use({ viewport: { width, height }, hasTouch: width === 390 });
    test("keeps the focused Add button in view after inserting a comment", async ({
      page,
    }) => {
      await open(page, "team");
      await button(page, "明暗を並べる").press("Enter");
      const dark = page.locator(".ex-frame").last();
      const add = dark.getByRole("button", { name: "追加", exact: true });
      const field = dark.getByLabel("コメントを書く");
      await add.press("Enter");
      await expect(field).toBeFocused();
      await expect(field).toHaveAccessibleDescription(
        "コメントを入力してください。",
      );
      const reply = "録音を聴きました。".repeat(12);
      await field.fill(reply);
      await expect(field).not.toHaveAttribute("aria-describedby");
      await page.keyboard.press("Tab");
      await expect(add).toBeFocused();
      await page.keyboard.press("Enter");
      await expect(dark.locator(".ex-comments p").last()).toContainText(reply);
      await expect(field).toHaveValue("");
      await expect(add).toBeFocused();
      await expect(add).toBeInViewport({ ratio: 1 });
    });
  });
}
