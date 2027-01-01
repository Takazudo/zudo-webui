import assert from "node:assert/strict";
import { createServer } from "node:http";
import { once } from "node:events";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, extname, join, resolve, sep } from "node:path";
import { chromium, expect } from "@playwright/test";

const colors = { light: "rgb(246, 245, 242)", dark: "rgb(38, 37, 36)" };
const proof = resolve("test-results/packages");
const shot = (page, name) =>
  page.screenshot({ path: join(proof, name + ".png"), animations: "disabled" });
async function serve(dir) {
  const server = createServer((req, res) => {
    try {
      const path = decodeURIComponent(
        new URL(req.url, "http://localhost").pathname,
      );
      const file = resolve(
        dir,
        "." + path + (!extname(path) ? "/index.html" : ""),
      );
      if (!file.startsWith(dir + sep)) throw Error("Outside dist");
      const type = {
        ".html": "text/html; charset=utf-8",
        ".js": "text/javascript",
        ".css": "text/css",
        ".svg": "image/svg+xml",
        ".woff2": "font/woff2",
        ".json": "application/json",
      }[extname(file)];
      const data = readFileSync(file);
      res
        .writeHead(200, { "Content-Type": type ?? "application/octet-stream" })
        .end(data);
    } catch {
      res.writeHead(404).end();
    }
  }).listen(0, "127.0.0.1");
  await once(server, "listening");
  return { server, url: "http://127.0.0.1:" + server.address().port };
}

async function reference(page, url, id) {
  const data = {};
  for (const slug of ["tree", "density"]) {
    await page.goto(url + "/components/" + slug + "/");
    const frame = page.frameLocator("iframe").first();
    await expect(frame.locator("html")).toHaveAttribute(
      "data-sg-preview-hydrated",
      "1",
    );
    await page.locator("iframe").first().scrollIntoViewIfNeeded();
    const target = frame
      .locator(slug === "tree" ? ".zui-tree-mark" : ".zui-action")
      .first();
    await expect(target).toBeVisible();
    await target.evaluate(() => document.fonts.ready);
    data[slug] = await target.evaluate((el) => [
      el.offsetWidth,
      el.offsetHeight,
      getComputedStyle(el).fontSize,
    ]);
    await shot(page, id + "-" + slug);
  }
  await page.goto(url + "/examples/doc/");
  await expect(page.locator("main[data-ready=true]")).toBeVisible();
  await page.getByRole("button", { name: "プレビュー", exact: true }).click();
  const article = page.locator(".ex-preview article:visible");
  await expect(article).toContainText("鍵盤に触れて");
  await page.evaluate(() => document.fonts.ready);
  await shot(page, id + "-doc");
  const geometry = () =>
    page.evaluate(() => {
      const svg = document.querySelector(".zui-envelope svg");
      const save = document
        .querySelector(".ex-frame [data-symbol=save]")
        .closest("button");
      return {
        size: save.offsetHeight,
        viewBox: svg.getAttribute("viewBox"),
        paths: Array.from(svg.querySelectorAll("path"), (p) =>
          p.getAttribute("d"),
        ),
        width: svg.getBoundingClientRect().width,
        height: svg.getBoundingClientRect().height,
      };
    });
  data.doc = await geometry();
  const touch = await page.evaluate(
    () => matchMedia("(pointer: coarse)").matches,
  );
  assert.equal(data.tree[1], touch ? 44 : 24);
  assert.equal(data.density[1], touch ? 44 : 28);
  await page.locator(".ex-bar select").nth(1).selectOption("150");
  await expect(article).toHaveCSS("font-size", "25.5px");
  assert.deepEqual(await geometry(), data.doc);
  await shot(page, id + "-doc-large");
  data.scaling = [];
  for (const size of [16, 20, 24]) {
    await page.evaluate(
      (n) => (document.documentElement.style.fontSize = n + "px"),
      size,
    );
    for (const density of ["compact", "standard"]) {
      await page.getByRole("combobox", { name: "操作" }).selectOption(density);
      const scaling = page.getByRole("combobox", { name: "本文" });
      await scaling.selectOption("100");
      await expect(article).toHaveCSS("font-size", size * 1.0625 + "px");
      const before = await geometry();
      assert.equal(
        before.size,
        Math.max(touch ? 44 : 0, size * (density === "compact" ? 1.75 : 2.25)),
      );
      await scaling.selectOption("150");
      await expect(article).toHaveCSS("font-size", size * 1.59375 + "px");
      assert.deepEqual(await geometry(), before);
      data.scaling.push({
        size,
        density,
        save: before.size,
        width: before.width,
        height: before.height,
      });
    }
  }
  await page.evaluate(() => (document.documentElement.style.fontSize = ""));
  await page.getByRole("button", { name: "失敗を試す" }).click();
  await expect(page.getByRole("alert")).toContainText("保存に失敗");
  await page.getByRole("button", { name: "再試行" }).click();
  await expect(
    page.getByText("このページを保存しました。").filter({ visible: true }),
  ).toBeVisible();
  return data;
}

async function expectValidMemo(input, error) {
  await expect(input).toHaveAttribute("aria-invalid", "false");
  await expect(input).not.toHaveAttribute("aria-describedby");
  await expect(input).toHaveAccessibleDescription("");
  await expect(error).toBeHidden();
}

async function checkMemoColors(notice, mode) {
  await expect(notice).toHaveAttribute("data-tone", "error");
  await expect(notice).toHaveAttribute("data-zui-notice-kind", "input-error");
  // The default swatches coincide. Compare the live field error with an
  // unmarked communication error under distinct overrides for this theme.
  const pairs = await notice.evaluate((field, theme) => {
    const sheet = document.createElement("style");
    sheet.textContent = `:root {
      --color-zui-error-${theme}: #112233;
      --color-zui-error-bg-${theme}: #e1e2e3;
      --color-zui-danger-${theme}: #aabbcc;
      --color-zui-danger-bg-${theme}: #121314;
    }`;
    const network = field.cloneNode(false);
    network.removeAttribute("data-zui-notice-kind");
    network.removeAttribute("role");
    network.setAttribute("aria-hidden", "true");
    const pair = (element) => {
      const style = getComputedStyle(element);
      return [style.color, style.backgroundColor];
    };
    try {
      document.head.append(sheet);
      field.after(network);
      return [pair(field), pair(network)];
    } finally {
      network.remove();
      sheet.remove();
    }
  }, mode);
  assert.deepEqual(pairs, [
    ["rgb(17, 34, 51)", "rgb(225, 226, 227)"],
    ["rgb(170, 187, 204)", "rgb(18, 19, 20)"],
  ]);
}

async function exercise(page, url, id, mode, touch) {
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto(url + "/");
  const folder = page.locator(".zui-tree-folder");
  const save = page.locator(".zui-button");
  const query = page.getByRole("searchbox");
  const input = page.locator("[name=memo]");
  const error = page.locator("#error");
  const theme = page.locator("select").first();
  const density = page.locator("select").last();
  await expect(folder).toBeEnabled();
  await expectValidMemo(input, error);
  await expect(page.locator("main")).toHaveCSS(
    "background-color",
    colors[mode],
  );
  await page.evaluate(() => document.fonts.ready);
  await shot(page, id + "-app");
  if (touch)
    assert(
      await save.evaluate(
        (el) => el.getBoundingClientRect().bottom <= innerHeight,
      ),
    );
  const other = mode === "dark" ? "light" : "dark";
  await page.emulateMedia({ colorScheme: other });
  await expect(page.locator("main")).toHaveCSS(
    "background-color",
    colors[other],
  );
  await theme.selectOption(mode);
  await expect(page.locator("main")).toHaveCSS(
    "background-color",
    colors[mode],
  );
  const metrics = [];
  for (const size of [16, 20, 24]) {
    await page.evaluate(
      (n) => (document.documentElement.style.fontSize = n + "px"),
      size,
    );
    for (const value of ["standard", "compact"]) {
      await density.selectOption(value);
      for (const scale of [1, 1.5]) {
        const data = await page.evaluate((factor) => {
          const prose = document.querySelector("article");
          prose.style.fontSize =
            factor === 1 ? "" : "calc(var(--text-zui-prose-body) * 1.5)";
          const style = getComputedStyle(prose);
          const box = (selector) =>
            document.querySelector(selector).getBoundingClientRect();
          const mark = box(".zui-tree-mark");
          const row = box(".zui-tree-folder");
          const controls = Array.from(
            document.querySelectorAll("input,select,button:not(dialog button)"),
            (el) => [el.offsetWidth, el.offsetHeight],
          );
          return {
            width: innerWidth,
            overflow: document.documentElement.scrollWidth - innerWidth,
            font: parseFloat(style.fontSize),
            leading: parseFloat(style.lineHeight),
            paragraph: parseFloat(
              getComputedStyle(prose.lastElementChild).marginTop,
            ),
            height: box(".zui-button").height,
            input: box("form input").height,
            mark: [mark.width, mark.height],
            end: row.right - mark.right,
            controls,
            gap: parseFloat(
              getComputedStyle(document.querySelector("form")).gap,
            ),
            lines: Math.round(
              box("article p").height / parseFloat(style.lineHeight),
            ),
          };
        }, scale);
        const font = size * 1.0625 * scale;
        const height = Math.max(
          touch ? 44 : 0,
          size * (value === "standard" ? 2.25 : 1.75),
        );
        assert.equal(data.overflow, 0);
        assert.equal(data.font, font);
        assert.equal(data.paragraph, font);
        assert(Math.abs(data.leading - font * 1.8) < 0.01);
        assert.equal(data.height, height);
        assert.equal(data.input, height);
        assert.equal(data.gap, size * (value === "standard" ? 0.75 : 0.5));
        assert.equal(data.end, 0);
        if (touch)
          assert(
            data.controls.every(([w, h]) => Math.min(w, h) >= 44) &&
              Math.min(...data.mark) >= 44,
          );
        metrics.push({ size, value, scale, ...data });
      }
    }
  }
  await shot(page, id + "-large");
  assert(metrics.some((row) => row.lines > 1));
  await page.evaluate(() => {
    document.documentElement.style.fontSize = "";
    document.querySelector("article").style.fontSize = "";
  });
  await density.selectOption("standard");
  const mark = folder.locator(".zui-tree-mark");
  if (touch) await mark.tap();
  else await mark.click();
  await expect(folder).toHaveAttribute("aria-expanded", "false");
  await folder.press("ArrowRight");
  await folder.press("ArrowRight");
  await expect(page.locator("[aria-current=page]")).toBeFocused();
  await page.keyboard.press("End");
  await page.keyboard.press("Enter");
  await expect(page.locator("article h2")).toContainText("フィルター");
  await query.fill("該当なし");
  await expect(page.getByText("表示するページがありません。")).toBeVisible();
  await shot(page, id + "-empty");
  await query.clear();
  await input.press("Tab");
  await expect(save).toBeFocused();
  assert(
    await save.evaluate((el) => {
      const r = el.getBoundingClientRect();
      return (
        el.matches(":focus-visible") &&
        getComputedStyle(el).outlineStyle !== "none" &&
        el.contains(
          document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2),
        )
      );
    }),
  );
  await save.press("Enter");
  await expect(page.getByRole("alert")).toContainText("メモを入力");
  await expect(input).toBeFocused();
  await expect(input).toHaveAttribute("aria-invalid", "true");
  await expect(input).toHaveAttribute("aria-describedby", "error");
  await expect(input).toHaveAccessibleDescription("メモを入力してください。");
  await expect(error).toBeVisible();
  await shot(page, id + "-error");
  await checkMemoColors(error.getByRole("alert"), mode);
  const memo = "音の立ち上がりと余韻を聴き比べます。".repeat(12);
  await input.fill(memo);
  await expect(input).toBeFocused();
  await expectValidMemo(input, error);
  await save.press("Enter");
  const dialog = page.getByRole("dialog");
  await expect(dialog).toContainText(memo);
  await expect(dialog.locator("[data-close]")).toBeFocused();
  assert(
    await dialog.evaluate(
      (el) =>
        el.scrollWidth <= el.clientWidth &&
        el.getBoundingClientRect().right <= innerWidth,
    ),
  );
  await shot(page, id + "-dialog");
  await page.keyboard.press("Escape");
  await expect(dialog).toBeHidden();
  await expect(save).toBeFocused();
  await expect(page.locator("output")).toHaveText(memo);
  assert.deepEqual(errors, []);
  return metrics;
}

export async function verifyBrowser(app, css, dist) {
  mkdirSync(proof, { recursive: true });
  const browser = await chromium.launch({
    executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH,
  });
  const target = await serve(app);
  const baseline = process.argv.includes("--reference")
    ? await serve(dist)
    : null;
  const results = { browser: browser.version() };
  try {
    for (const [width, height] of [
      [1440, 900],
      [390, 844],
    ]) {
      for (const colorScheme of ["light", "dark"]) {
        const id = width + "-" + colorScheme;
        const page = await browser.newPage({
          viewport: { width, height },
          hasTouch: width === 390,
          colorScheme,
          locale: "ja",
          reducedMotion: "reduce",
        });
        page.setDefaultTimeout(6000);
        await page.setContent(
          '<!doctype html><div data-density="compact"><button class="zui-button">保存</button></div>',
        );
        const tokens = await page.addStyleTag({
          path: join(dirname(css), "tokens.css"),
        });
        assert.equal(
          await page
            .locator("button")
            .evaluate((el) =>
              getComputedStyle(el)
                .getPropertyValue("--size-zui-ui-control")
                .trim(),
            ),
          "1.75rem",
        );
        await tokens.evaluate((el) => el.remove());
        await page.addStyleTag({ path: css });
        await expect(page.locator("body")).toHaveCSS(
          "box-sizing",
          "content-box",
        );
        await expect(page.locator("button")).toHaveCSS(
          "height",
          width === 390 ? "44px" : "28px",
        );
        results[id] = await exercise(
          page,
          target.url,
          id,
          colorScheme,
          width === 390,
        );
        await page.emulateMedia({ colorScheme });
        if (baseline)
          results[id + "-reference"] = await reference(page, baseline.url, id);
        await page.close();
        console.log("Verified", id);
      }
    }
    const page = await browser.newPage();
    await page.goto(target.url);
    await expect(page.locator(".zui-tree-folder")).toBeEnabled();
    for (const width of [767, 768, 769]) {
      await page.setViewportSize({ width, height: 900 });
      assert.equal(
        await page
          .locator(".layout")
          .evaluate(
            (el) => getComputedStyle(el).gridTemplateColumns.split(" ").length,
          ),
        width < 768 ? 1 : 2,
      );
    }
    for (const width of [119, 120, 121, 191, 192, 193]) {
      await page
        .locator(".zui-tree")
        .evaluate((el, w) => (el.style.width = w + "px"), width);
      assert.deepEqual(
        await page
          .locator(".zui-tree-folder")
          .evaluate((el) => [
            getComputedStyle(el).flexDirection,
            el.scrollWidth <= el.clientWidth,
            parseFloat(getComputedStyle(el).paddingLeft) === 0,
          ]),
        [width < 120 ? "column" : "row", true, width < 192],
      );
    }
    await page.locator("[name=memo]").fill("表示確認");
    await page.locator(".zui-button").click();
    const dialog = page.getByRole("dialog");
    for (const [width, height] of [
      [591, 900],
      [592, 900],
      [593, 900],
      [900, 399],
      [900, 400],
      [900, 401],
    ]) {
      await page.setViewportSize({ width, height });
      const box = await dialog.boundingBox();
      assert(
        Math.abs(
          box.width -
            Math.min(608, width * (width <= 592 || height <= 400 ? 0.9 : 0.94)),
        ) < 0.1,
      );
      assert(box.y >= 0 && box.y + box.height <= height);
    }
    writeFileSync(
      join(proof, "metrics.json"),
      JSON.stringify(results, null, 2),
    );
  } finally {
    target.server.close();
    baseline?.server.close();
    await browser.close();
  }
}
