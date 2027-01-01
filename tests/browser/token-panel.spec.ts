import { test, expect, type Page } from "@playwright/test";

test.use({ viewport: { width: 1440, height: 900 }, colorScheme: "light" });

async function open(page: Page, route: string) {
  await page.goto(route);
  const color = page.getByRole("tab", { name: /^Color/ });
  if (!(await color.isVisible())) {
    const trigger = page.getByRole("button", {
      name:
        route === "/tokens/"
          ? /^Preview tokens/
          : /Open component tokens panel/,
    });
    await trigger.press("Enter");
  }
  await expect(color).toBeVisible();
}

async function spacing(page: Page) {
  await page.getByRole("tab", { name: /Spacing/ }).click();
  const panel = page.getByRole("tabpanel", { name: "Spacing" });
  await expect(panel.locator(".tokenpanel-preview-glyph--bar")).toHaveCount(7);
  const input = panel.getByLabel("--spacing-zui-ui-compact-inset value");
  await expect(input).toHaveValue("0.75");
  await input.fill("2");
  await input.press("Enter");
  await expect(
    panel.locator(
      '[data-css-var="--spacing-zui-ui-compact-inset"] .tokenpanel-preview-glyph',
    ),
  ).toHaveAttribute("title", "32px");
}

async function palette(page: Page) {
  await page.getByRole("tab", { name: /Palette/ }).click();
  await page.getByTestId("palette-edit-group-header-zui-brand").click();
  await page.getByTestId("palette-edit-swatch-ui-palette-zui-brand-4").click();
  await page
    .getByTestId("palette-edit-direct")
    .getByTestId("color-field-swatch")
    .click();
  const hex = page.getByLabel("Hex color value");
  await expect(hex).toHaveValue("#895629");
  await hex.fill("#005f73");
  await hex.press("Enter");
  await expect(page.getByTestId("palette-readout-hex")).toContainText(
    "#005f73",
  );
  if (await hex.isVisible()) await hex.press("Escape");
}

test("dashboard and component catalog keep reference values while a new preview receives saved edits", async ({
  page,
}) => {
  test.setTimeout(120000);
  await open(page, "/tokens/");
  const reference = page.locator("article");
  const before = await reference.innerText();
  await spacing(page);
  await expect(page.locator("html")).toHaveCSS(
    "--spacing-zui-ui-compact-inset",
    /^0?\.75rem$/,
  );
  expect(await reference.innerText()).toBe(before);
  await page.getByRole("button", { name: "Close panel" }).click();
  await open(page, "/components/");
  const catalogButton = page.locator("button.zui-button").first();
  await expect(catalogButton).toHaveCSS("background-color", "rgb(137, 86, 41)");
  await palette(page);
  await expect(catalogButton).toHaveCSS("background-color", "rgb(137, 86, 41)");
  await page.goto("/components/density/");
  const frame = page.frameLocator("iframe").first();
  const sample = frame.locator(".zui-sample");
  await expect(sample).toHaveCSS("padding", "32px");
  await expect(sample.locator("article")).toHaveCSS("padding", "16px");
  await expect(sample.locator("article a")).toHaveCSS("min-height", "36px");
  await expect(sample.locator("nav a").first()).toHaveCSS(
    "background-color",
    /^oklch/,
  );
  await expect(page.locator("html")).toHaveCSS(
    "--spacing-zui-ui-compact-inset",
    /^0?\.75rem$/,
  );
  await page.getByRole("button", { name: "Close panel" }).click();
  await page
    .getByRole("combobox", { name: "ツールバーの密度" })
    .selectOption("standard");
  await expect(sample).toHaveCSS("padding", "16px");
  await page.reload();
  await expect(sample).toHaveCSS("padding", "32px");
  await page
    .getByRole("button", { name: "Open component tokens panel" })
    .click();
  await page.locator('[data-zdtp-action="reset"]').click();
  await expect(sample).toHaveCSS("padding", "12px");
  await expect(sample.locator("nav a").first()).toHaveCSS(
    "background-color",
    "rgb(137, 86, 41)",
  );
  await page.reload();
  await expect(sample).toHaveCSS("padding", "12px");
});

test("palette changes and semantic references reach the real button independently in each mode", async ({
  page,
}) => {
  test.setTimeout(120000);
  await open(page, "/components/button/");
  const frame = page.frameLocator("iframe").first();
  const root = frame.locator("html");
  const save = frame.getByRole("button", { name: "保存", exact: true });
  const light = "rgb(137, 86, 41)",
    dark = "rgb(174, 133, 86)";
  await expect(save).toHaveCSS("background-color", light);
  await palette(page);
  await expect(save).toHaveCSS("background-color", /^oklch/);
  await page.getByRole("button", { name: "Undo", exact: true }).click();
  await expect(save).toHaveCSS("background-color", light);
  await page.getByRole("button", { name: "Redo", exact: true }).click();
  await expect(save).toHaveCSS("background-color", /^oklch/);
  await page.emulateMedia({ colorScheme: "dark" });
  await expect(save).toHaveCSS("background-color", dark);
  await page.getByRole("tab", { name: /^Color/ }).click();
  const select = page.getByLabel("--color-zui-primary-light tier reference");
  await select.selectOption({ label: "--palette-zui-blue-2 (#3d607e)" });
  await expect(save).toHaveCSS("background-color", dark);
  await expect
    .poll(() =>
      root.evaluate((el) =>
        el.style.getPropertyValue("--color-zui-primary-light"),
      ),
    )
    .toBe("var(--palette-zui-blue-2)");
  await page.emulateMedia({ colorScheme: "light" });
  await expect(save).toHaveCSS("background-color", "rgb(61, 96, 126)");
  await page.reload();
  await expect(save).toHaveCSS("background-color", "rgb(61, 96, 126)");
  await page.locator('[data-zdtp-action="reset"]').click();
  await expect(save).toHaveCSS("background-color", light);
});

test("Load migrates the old swatch and its alias without enabling alias writes", async ({
  page,
}) => {
  await open(page, "/components/button/");
  const frame = page.frameLocator("iframe").first();
  const save = frame.getByRole("button", { name: "保存", exact: true });
  const root = frame.locator("html");
  const light = "rgb(137, 86, 41)";
  await expect(save).toHaveCSS("background-color", light);
  await page.locator('[data-zdtp-action="import"]').click();
  const dialog = page.getByRole("dialog", { name: "Load Design Tokens" });
  await dialog.getByLabel("Design tokens JSON").fill(
    JSON.stringify({
      $schema: "zudo-design-tokens/v3",
      tabs: {
        "ui-palette": {
          swatches: {
            "--palette-zui-brand-4": "#456789",
            "--palette-zui-orange-light": "#abcdef",
          },
        },
      },
    }),
  );
  const load = dialog.getByRole("button", { name: "Load", exact: true });
  await expect(load).toBeVisible();
  await expect(save).toHaveCSS("background-color", light);
  await load.click();
  await expect(save).toHaveCSS("background-color", "rgb(171, 205, 239)");
  await expect(root).toHaveCSS("--palette-zui-brand-4", "#456789");
  expect(
    await root.evaluate((el) =>
      el.style.getPropertyValue("--palette-zui-orange-light"),
    ),
  ).toBe("");
  await dialog.getByRole("button", { name: "Close", exact: true }).click();
  await page.emulateMedia({ colorScheme: "dark" });
  await expect(save).toHaveCSS("background-color", "rgb(174, 133, 86)");
  await page.emulateMedia({ colorScheme: "light" });
  await page.locator('[data-zdtp-action="reset"]').click();
  await expect(save).toHaveCSS("background-color", light);
});

for (const version of ["v2", "v3"]) {
  test(
    "Load restores mixed legacy " + version + " roles and dimensions",
    async ({ page }) => {
      await open(page, "/components/density/");
      const frame = page.frameLocator("iframe").first();
      const sample = frame.locator(".zui-sample");
      const action = sample.locator("nav .zui-action");
      const group = (name: string) => (version === "v2" ? "raw" : name);
      await page.locator('[data-zdtp-action="import"]').click();
      const dialog = page.getByRole("dialog", { name: "Load Design Tokens" });
      await dialog.getByLabel("Design tokens JSON").fill(
        JSON.stringify({
          $schema: "zudo-design-tokens/" + version,
          tabs: {
            "ui-palette": {
              [group("swatches")]: {
                "--palette-zui-brand-4": "#456789",
                "--palette-zui-orange-light": "#abcdef",
                "--palette-zui-orange-dark": "#bccdee",
              },
            },
            "ui-color": {
              [group("roles")]: {
                "--color-zui-primary-light": "#112233",
                "--color-zui-unread-light": "var( --palette-zui-orange-light )",
                "--color-zui-primary-dark":
                  "var(--palette-zui-orange-dark, red)",
              },
            },
            "ui-spacing": {
              [group("rhythm")]: { "--spacing-zui-ui-compact-inset": "2rem" },
            },
            "ui-font": { [group("type")]: { "--text-zui-ui-label": "1rem" } },
            "ui-size": {
              [group("metrics")]: { "--size-zui-ui-compact-control": "3rem" },
            },
          },
        }),
      );
      const load = dialog.getByRole("button", { name: "Load", exact: true });
      await expect(load).toBeVisible();
      await expect(sample).toHaveCSS("padding", "12px");
      await load.click();
      await expect(action).toHaveCSS("background-color", "rgb(17, 34, 51)");
      await expect(frame.locator("html")).toHaveCSS(
        "--color-zui-unread-light",
        "#abcdef",
      );
      await expect(sample).toHaveCSS("padding", "32px");
      await expect(action).toHaveCSS("font-size", "16px");
      await expect(action).toHaveCSS("min-height", "48px");
      await expect(sample.locator("article .zui-action")).toHaveCSS(
        "min-height",
        "36px",
      );
      await dialog.getByRole("button", { name: "Close", exact: true }).click();
      await page.emulateMedia({ colorScheme: "dark" });
      await expect(action).toHaveCSS("background-color", "rgb(188, 205, 238)");
      expect(
        await frame
          .locator("html")
          .evaluate((el) =>
            ["light", "dark"].map((mode) =>
              el.style.getPropertyValue("--palette-zui-orange-" + mode),
            ),
          ),
      ).toEqual(["", ""]);
      await page.emulateMedia({ colorScheme: "light" });
      await page.locator('[data-zdtp-action="reset"]').click();
      await expect(sample).toHaveCSS("padding", "12px");
      await expect(action).toHaveCSS("font-size", "14px");
      await expect(action).toHaveCSS("min-height", "28px");
      await expect(action).toHaveCSS("background-color", "rgb(137, 86, 41)");
    },
  );
}
