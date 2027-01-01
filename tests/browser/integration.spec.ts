import { test, expect } from "@playwright/test";
import { execFileSync } from "node:child_process";
import { cpSync, globSync, readFileSync } from "node:fs";
import { basename, join } from "node:path";
import { load } from "cheerio";
import { products } from "../../src/examples/fixtures";
import { UI_TOKEN_VARIANTS } from "../../src/styleguide/token-manifest";

test("Tree keeps expansion through filtering and its disclosure at the right edge", async ({
  page,
}) => {
  await page.goto("/components/preview/?slug=tree&variant=Pair");
  const nav = page.getByRole("navigation", { name: "入門編", exact: true });
  const query = page.getByRole("searchbox", {
    name: "入門編を検索",
    exact: true,
  });
  const toggle = nav.getByRole("button", { name: /「実践ガイド」/ });
  const initial = page.url();
  await expect(toggle).toHaveAttribute("aria-expanded", "false");
  await toggle.press("Enter");
  await expect(page).toHaveURL(initial);
  await query.fill("音の輪郭");
  await expect(nav.getByRole("link", { name: /ADSR/ })).toBeVisible();
  await query.clear();
  await expect(toggle).toHaveAttribute("aria-expanded", "true");
  expect(
    await toggle.evaluate((el) =>
      Math.abs(
        el.parentElement!.getBoundingClientRect().right -
          el.getBoundingClientRect().right,
      ),
    ),
  ).toBeLessThan(1);
});

test("standard home and component catalog route from the keyboard", async ({
  page,
}) => {
  await page.goto("/");
  await expect(page.locator("main h1")).toHaveText("zudo-webui");
  await expect(page.locator("main .zui-sample")).toHaveCount(0);
  await page
    .locator("header[data-header]")
    .getByRole("link", { name: "コンポーネント", exact: true })
    .filter({ visible: true })
    .press("Enter");
  const query = page.locator(".sg-search-field input");
  await query.fill("Tree");
  await page.locator('main a[href="/components/tree"]').press("Enter");
  // The indicator persists on both pages. Wait for the destination itself
  // before asking history to go back, including on a cold browser.
  await expect(page).toHaveURL(/\/components\/tree\/?$/);
  await expect(
    page.frameLocator("iframe").first().locator("html"),
  ).toHaveAttribute("data-sg-preview-hydrated", "1");
  await expect(page.locator(".zui-route-status")).toHaveCount(1);
  await page.goBack();
  await expect(page).toHaveURL(/\/components\/$/);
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

test("Rounded semantic anchors and global search reach each described example", async ({
  page,
}) => {
  const entries: { url: string; body: string }[] = await (
    await page.request.get("/search-index.json")
  ).json();
  for (const [slug, [title, description]] of Object.entries(products)) {
    const path = "/examples/" + slug + "/";
    await page.goto("/collections/zudo-icons/#item-success");
    await expect(page.locator("#item-success")).toBeVisible();
    await expect(page.locator('[id^="item-"]')).toHaveCount(12);
    await page.getByRole("button", { name: "検索", exact: true }).click();
    const input = page.locator("[data-search-input]:visible");
    await input.fill(title);
    const link = page
      .getByRole("dialog")
      .getByRole("article")
      .first()
      .getByRole("link");
    await expect(link).toHaveAttribute("href", path);
    await expect(link.locator("p")).toBeVisible();
    await expect(link.locator("p")).toHaveText(description);
    await expect(link).toHaveAccessibleName(title + " " + description);
    await input.press("Enter");
    await expect(page).toHaveURL(path);
    await expect(page.locator("main[data-ready=true]")).toBeVisible();
    await expect(page.locator('meta[name="description"]')).toHaveAttribute(
      "content",
      description,
    );
    const body = entries.find((entry) => entry.url === path)!.body;
    expect(body).not.toMatch(
      /表示するページがありません|保存した記事はありません|#[a-f0-9]{6}/i,
    );
    expect(new Set(body.split("\n")).size).toBe(body.split("\n").length);
  }
});

test("global search exposes every dashboard token", async ({ page }) => {
  test.setTimeout(90000);
  const names = new Set(UI_TOKEN_VARIANTS.map((row) => row.cssVar));
  expect(names.size).toBeGreaterThan(0);
  await page.goto("/docs/getting-started/layout/");
  const input = page.locator("[data-search-input]:visible");
  const link = page
    .getByRole("dialog")
    .getByRole("article")
    .first()
    .getByRole("link");
  await page.getByRole("button", { name: "検索", exact: true }).click();
  for (const name of names) {
    await input.fill(name);
    await input.press("ArrowDown");
    await expect(link).toHaveAttribute("href", "/tokens/");
    await expect(link.locator("mark").first()).toBeVisible();
    await expect(link.locator("mark").first()).toHaveText(name);
    await expect(link).toHaveAccessibleName(
      new RegExp("デザイントークン.*" + name),
    );
  }
});

for (const key of ["--color-zui-primary", "--size-zui-ui-control"]) {
  test("Enter opens the dashboard for " + key, async ({ page }) => {
    await page.goto("/docs/getting-started/layout/");
    await page.getByRole("button", { name: "検索", exact: true }).click();
    const input = page.locator("[data-search-input]:visible");
    await input.fill(key);
    await expect(
      page.getByRole("dialog").getByRole("article").first(),
    ).toContainText(key);
    await input.press("Enter");
    await expect(page).toHaveURL("/tokens/");
    await expect(
      page
        .locator("article li code")
        .filter({ hasText: key + ":" })
        .first(),
    ).toBeVisible();
  });
}

test("scoped CLI rows agree with the dashboard, preview and frame write policy", async ({
  page,
}) => {
  const key = "--size-zui-ui-control";
  const rows = UI_TOKEN_VARIANTS.filter((v) => v.cssVar === key);
  expect(rows.map((v) => v.value)).toEqual([
    "var(--size-zui-ui-standard-control)",
    "var(--size-zui-ui-compact-control)",
    "var(--size-zui-ui-standard-control)",
  ]);
  const sources = UI_TOKEN_VARIANTS.filter(
    (row) =>
      row.cssVar === "--size-zui-ui-standard-control" ||
      row.cssVar === "--size-zui-ui-compact-control",
  );
  expect(sources.map((row) => [row.cssVar, row.value]).sort()).toEqual([
    ["--size-zui-ui-compact-control", "1.75rem"],
    ["--size-zui-ui-standard-control", "2.25rem"],
  ]);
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
  // A same-origin sibling has the wrong source even for writable keys.
  await page
    .locator("iframe")
    .first()
    .evaluate(async (el) => {
      const sibling = document.createElement("iframe");
      document.body.append(sibling);
      const target = (el as HTMLIFrameElement).contentWindow!;
      await new Promise<void>((resolve) => {
        target.addEventListener("message", function received(event) {
          if (event.source !== sibling.contentWindow) return;
          target.removeEventListener("message", received);
          resolve();
        });
        const script = document.createElement("script");
        script.textContent =
          'parent.document.querySelector("iframe").contentWindow.postMessage({source:"zudo-sg-token-tweak-bridge",type:"apply-css-vars",vars:[["--spacing-zui-ui-compact-inset","8rem"]]},parent.location.origin)';
        sibling.contentDocument!.body.append(script);
      });
      sibling.remove();
    });
  await expect(root).toHaveCSS("--spacing-zui-ui-compact-inset", /^0?\.75rem$/);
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
            ["--spacing-zui-ui-compact-inset", "2rem"],
          ],
        },
        location.origin,
      );
    }, key);
  await expect
    .poll(() =>
      root.evaluate((el) =>
        el.style.getPropertyValue("--spacing-zui-ui-compact-inset"),
      ),
    )
    .toBe("2rem");
  expect(
    await root.evaluate((el) =>
      el.style.getPropertyValue("--color-zui-primary"),
    ),
  ).toBe("");
  await expect(frame.locator(".zui-sample")).toHaveCSS("padding", "32px");
  expect(
    await root.evaluate((el, key) => el.style.getPropertyValue(key), key),
  ).toBe("");
  for (const density of ["compact", "standard"]) {
    const element = frame.locator('[data-density="' + density + '"]').first();
    expect(rows.find((v) => v.selector?.includes(density))?.value).toBe(
      "var(--size-zui-ui-" + density + "-control)",
    );
    const value = density === "compact" ? "1.75rem" : "2.25rem";
    expect(
      await element.evaluate(
        (el, key) => getComputedStyle(el).getPropertyValue(key).trim(),
        key,
      ),
    ).toBe(value);
  }
});

test("published setup installs both consumers from a clean directory before e2e", async ({
  page,
}, testInfo) => {
  await page.goto("/docs/development/toolchain/");
  const commands = (await page.locator("article pre").allTextContents())
    .join("\n")
    .split("\n");
  const root = commands.indexOf("mise exec -- pnpm install --frozen-lockfile");
  const args = ["--dir", "tests/consumers", "install", "--frozen-lockfile"];
  expect(root).toBeGreaterThanOrEqual(0);
  expect(commands[root + 1]).toBe("mise exec -- pnpm " + args.join(" "));
  expect(commands.indexOf("mise exec -- pnpm test:e2e")).toBeGreaterThan(
    root + 1,
  );

  // Install from the populated store in a fresh Playwright output directory.
  // The bundle script also rejects inputs resolved above the fixture.
  const cwd = testInfo.outputPath("setup");
  const consumers = join(cwd, "tests/consumers");
  cpSync("tests/consumers", consumers, {
    recursive: true,
    filter: (path) => basename(path) !== "node_modules",
  });
  execFileSync("pnpm", [...args, "--offline"], { cwd });
  for (const renderer of ["react", "preact"]) {
    const bundle = execFileSync(process.execPath, ["bundle.mjs", renderer], {
      cwd: consumers,
      maxBuffer: 2 ** 21,
    });
    expect(bundle.length).toBeGreaterThan(0);
    console.log(renderer, "clean consumer bytes", bundle.length);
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

test("static bookmarks preserve search and fragment without an extra history entry", async ({
  page,
}) => {
  await page.goto("/");
  await page.goto("/docs/layout/?ref=bookmark#tree");
  await expect(page).toHaveURL(
    "/docs/getting-started/layout/?ref=bookmark#tree",
  );
  await expect(page.locator("#tree")).toBeInViewport();
  await page.goBack();
  await expect(page).toHaveURL("/");
  await page.goto("/examples/");
  await expect(page).toHaveURL("/docs/products/");
  for (const id of Object.keys(products))
    await expect(
      page.locator('article a[href="/examples/' + id + '/"]'),
    ).toBeVisible();
});

test("edits survive navigation from the dashboard via the catalog into a preview", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/tokens/");
  await page.getByRole("button", { name: /^Preview tokens/ }).click();
  await page.getByRole("tab", { name: /Spacing/ }).click();
  const input = page.getByLabel("--spacing-zui-ui-compact-inset value");
  await input.fill("2");
  await input.press("Enter");
  await expect(
    page.locator(
      '[data-css-var="--spacing-zui-ui-compact-inset"] .tokenpanel-preview-glyph',
    ),
  ).toHaveAttribute("title", "32px");
  await page.getByRole("button", { name: "Close panel" }).click();
  await page
    .locator("header[data-header]")
    .getByRole("link", { name: "コンポーネント", exact: true })
    .filter({ visible: true })
    .press("Enter");
  await page.locator('main a[href="/components/density"]').press("Enter");
  const frame = page.frameLocator("iframe").first();
  await expect(frame.locator(".zui-sample")).toHaveCSS("padding", "32px");
  await expect(frame.locator(".zui-prose")).toHaveCSS("padding", "16px");
  await expect(page.locator("html")).toHaveCSS(
    "--spacing-zui-ui-compact-inset",
    /^0?\.75rem$/,
  );
});
