import { test, expect } from "@playwright/test";
import { execFileSync } from "node:child_process";
import { globSync, readFileSync } from "node:fs";
import { load } from "cheerio";
import { UI_TOKEN_VARIANTS } from "../../src/styleguide/token-manifest";

test("site Tree preserves expansion while filtering and routes from the keyboard", async ({
  page,
}) => {
  await page.goto("/");
  const nav = page.getByRole("navigation", { name: "リファレンス" });
  const query = page.getByRole("searchbox", { name: "目次を検索" });
  const toggle = nav.getByRole("button", { name: /コンポーネント/ });
  await expect(toggle).toHaveAttribute("aria-expanded", "false");
  await toggle.press("Enter");
  await expect(page).toHaveURL(/4398\/$/);
  await query.fill("組版");
  await expect(nav.getByRole("link", { name: /領域別/ })).toBeVisible();
  await query.clear();
  await expect(toggle).toHaveAttribute("aria-expanded", "true");
  await nav.getByRole("link", { name: "Tree", exact: true }).press("Enter");
  // The indicator persists on both pages. Wait for the destination itself
  // before asking history to go back, including on a cold browser.
  await expect(page).toHaveURL(/\/components\/tree\/$/);
  await expect(
    page.frameLocator("iframe").first().locator("html"),
  ).toHaveAttribute("data-sg-preview-hydrated", "1");
  await expect(page.locator(".zui-route-status")).toHaveCount(1);
  await page.goBack();
  await expect(page).toHaveURL(/4398\/$/);
  await expect(query).toBeVisible();
  await expect(page.locator(".zui-route-status")).toHaveCount(1);
});

test("all catalog frames hydrate from deep links, with adjacent usage guidance", async ({
  page,
}) => {
  test.setTimeout(90000);
  const errors: string[] = [];
  page.on("pageerror", (err) => errors.push(err.message));
  const frames = new Set<string>();
  for (const file of globSync("dist/components/*/index.html")) {
    if (file.includes("/preview/")) continue;
    const $ = load(readFileSync(file));
    expect($("article h2").length).toBeGreaterThan(0);
    expect($("iframe").length).toBeGreaterThan(0);
    $("iframe").each((_, frame) => {
      frames.add($(frame).attr("src")!);
    });
  }
  expect(frames.size).toBeGreaterThanOrEqual(7);
  for (const src of frames) {
    await page.goto(src);
    await expect(page.locator("html")).toHaveAttribute(
      "data-sg-preview-hydrated",
      "1",
    );
  }
  console.log("Hydrated variants", frames.size);
  expect(errors).toEqual([]);
});

test("Rounded semantic anchors and global search reach a working example", async ({
  page,
}) => {
  await page.goto("/collections/zudo-icons/#item-success");
  await expect(page.locator("#item-success")).toBeVisible();
  await expect(page.locator('[id^="item-"]')).toHaveCount(12);
  await page.getByRole("button", { name: "検索", exact: true }).click();
  await page.locator("[data-search-input]:visible").fill("Website Planner");
  await expect(
    page.getByRole("dialog").getByRole("article").first(),
  ).toContainText("Website Planner");
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL(/\/examples\/plan\/$/);
  await expect(page.locator("main[data-ready=true]")).toBeVisible();
});

test("scoped CLI rows agree with the dashboard, preview and frame write policy", async ({
  page,
}) => {
  const key = "--size-zui-ui-control";
  const rows = UI_TOKEN_VARIANTS.filter((v) => v.cssVar === key);
  expect(rows.map((v) => v.value)).toEqual(["2.25rem", "1.75rem", "2.25rem"]);
  expect(rows.every((v) => v.readonly)).toBe(true);
  await page.goto("/tokens/");
  const declarations = page
    .locator("article li")
    .filter({ hasText: key + ":" });
  await expect(declarations).toHaveCount(3);
  for (const [i, row] of rows.entries()) {
    await expect(declarations.nth(i)).toContainText(row.value);
    await expect(declarations.nth(i)).toContainText("read-only");
  }
  await page.goto("/components/density/");
  const frame = page.frameLocator("iframe").first();
  const root = frame.locator("html");
  await expect(root).toHaveAttribute("data-sg-preview-hydrated", "1");
  await page
    .locator("iframe")
    .first()
    .evaluate((el, key) => {
      (el as HTMLIFrameElement).contentWindow!.postMessage(
        {
          source: "zudo-sg-token-tweak-bridge",
          type: "apply-css-vars",
          vars: [
            [key, "10rem"],
            ["--color-zui-primary", "red"],
          ],
        },
        location.origin,
      );
    }, key);
  await expect
    .poll(() =>
      root.evaluate((el) => el.style.getPropertyValue("--color-zui-primary")),
    )
    .toBe("red");
  expect(
    await root.evaluate((el, key) => el.style.getPropertyValue(key), key),
  ).toBe("");
  for (const density of ["compact", "standard"]) {
    const element = frame.locator('[data-density="' + density + '"]').first();
    const value = rows.find((v) => v.selector?.includes(density))!.value;
    expect(
      await element.evaluate(
        (el, key) => getComputedStyle(el).getPropertyValue(key).trim(),
        key,
      ),
    ).toBe(value);
  }
});

for (const renderer of ["react", "preact"]) {
  test(
    renderer + " isolated CSS, Tree and Button consumer",
    async ({ page }) => {
      const bundle = execFileSync(process.execPath, ["bundle.mjs", renderer], {
        cwd: "tests/consumers",
        encoding: "utf8",
        maxBuffer: 2 ** 21,
      });
      const errors: string[] = [];
      page.on("pageerror", (e) => errors.push(e.message));
      await page.route("**/adapter.js", (route) =>
        route.fulfill({ contentType: "text/javascript", body: bundle }),
      );
      await page.route("**/fixture/**", (route) =>
        route.fulfill({
          contentType: "text/html",
          body: '<!doctype html><html lang="ja"><link rel="stylesheet" href="/zudo-ui.css"><main></main><script src="/adapter.js"></script></html>',
        }),
      );
      await page.goto("/zudo-ui.css");
      await page.setContent(
        '<iframe src="/fixture/?slug=controls&variant=Pair"></iframe>',
      );
      const frame = page.frameLocator("iframe");
      const save = frame.getByRole("button", { name: "保存", exact: true });
      await expect(save).toHaveCSS("height", "28px");
      await save.click();
      await expect(frame.locator("output")).toHaveText("1");
      const fold = frame.locator(".zui-tree-toggle");
      await expect(fold).toHaveCSS("width", "24px");
      await fold.press("Enter");
      await expect(frame.locator("#chapters")).toBeHidden();
      await expect(frame.locator("a").first()).toHaveAttribute(
        "href",
        "#guide",
      );
      if (renderer === "react") {
        await page.evaluate(
          () =>
            new Promise<void>((resolve) => {
              const target = document.querySelector("iframe")!.contentWindow!;
              const sessionId = crypto.randomUUID();
              function ready(e: MessageEvent) {
                if (
                  e.source !== target ||
                  e.origin !== location.origin ||
                  e.data.type !== "sg:ready" ||
                  e.data.sessionId !== sessionId
                )
                  return;
                removeEventListener("message", ready);
                target.postMessage(
                  {
                    ...e.data,
                    type: "sg:updateProps",
                    sequence: 1,
                    props: { busy: true },
                  },
                  location.origin,
                );
                resolve();
              }
              addEventListener("message", ready);
              target.postMessage(
                {
                  v: 1,
                  runtimeVersion: 1,
                  type: "sg:requestReady",
                  slug: "controls",
                  variant: "Pair",
                  sessionId,
                },
                location.origin,
              );
            }),
        );
        await expect(
          frame.getByRole("button", { name: "保存中…" }),
        ).toBeDisabled();
        await expect(frame.locator("#chapters")).toBeHidden();
      }
      await fold.click();
      await expect(frame.getByRole("link", { name: "組版" })).toHaveAttribute(
        "aria-current",
        "page",
      );
      expect(errors).toEqual([]);
    },
  );
}

test("catalog filters fit at a 195 CSS pixel viewport", async ({ page }) => {
  await page.setViewportSize({ width: 195, height: 422 });
  for (const path of ["/components/", "/collections/zudo-icons/"]) {
    await page.goto(path);
    const input = page.locator(".sg-search-field input");
    await input.fill(path === "/components/" ? "Tree" : "保存");
    await expect(input).toBeFocused();
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth),
    ).toBeLessThanOrEqual(195);
  }
});
