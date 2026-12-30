import { readFileSync } from "node:fs";
import { afterEach, expect, expectTypeOf, test, vi } from "vitest";
import { h, Show, signal, type Child } from "@takazudo/zfb/zudo-react";
import {
  renderClient,
  type ClientTest,
} from "@takazudo/zfb/zudo-react/testing";
import { Notice, type NoticeProps } from "../ui/notice";
import { States, Retry } from "../ui/notice/notice.stories";
import { deserialize, SCHEMA_V3 } from "@takazudo/zdtp";
import { createPreviewTokenPanelConfig } from "@takazudo/zudo-sg/token-tweak";
import { tabs } from "../src/config/preview-token-panel-tabs";
import { UI_TOKEN_VARIANTS as variants } from "../src/styleguide/token-manifest";

// After pnpm build:css, set ZUI_TEST_DIST_CSS=1 to exercise the shipped sheet.
const css =
  process.env.ZUI_TEST_DIST_CSS === "1"
    ? readFileSync("dist/zudo-ui.css", "utf8")
    : [
        "src/styles/ui-tokens.css",
        "src/styles/scopes.css",
        "ui/notice/notice.css",
      ]
        .map((path) => readFileSync(path, "utf8"))
        .join("\n");
const config = createPreviewTokenPanelConfig({ tabs, variants });
const style = document.createElement("style");
const root = document.documentElement.style;
const tones = {
  default: "neutral",
  busy: "progress",
  info: "info",
  success: "success",
  warning: "warning",
  error: "danger",
};

let rendered: ClientTest;
function mount(mode: "light" | "dark", extra?: Child) {
  // happy-dom has no light-dark() implementation. Only choose a side here.
  // Resolve all var() chains and selectors through the DOM's CSS engine.
  style.textContent = css.replace(
    /light-dark\(\s*(var\([^)]+\)),\s*(var\([^)]+\))\s*\)/g,
    mode === "light" ? "$1" : "$2",
  );
  document.head.append(style);
  rendered = renderClient(
    h(
      () =>
        h(
          "section",
          null,
          States.render(),
          Retry.render(),
          h("a", { class: "zui-action" }),
          extra,
        ),
      null,
    ),
    { document },
  );
  expect(rendered.diagnostics).toEqual([]);
}
afterEach(() => {
  rendered?.dispose();
  style.remove();
  vi.useRealTimers();
  document.documentElement.removeAttribute("style");
});
const computed = (selector: string) =>
  getComputedStyle(document.querySelector(selector)!);
const colors = (selector: string) => [
  computed(selector).color,
  computed(selector).backgroundColor,
];

const validation = ["#112233", "#e1e2e3"];
const failure = ["#aabbcc", "#121314"];
function setErrorColors(mode: "light" | "dark") {
  for (const [role, [fg, bg]] of Object.entries({
    error: validation,
    danger: failure,
  })) {
    root.setProperty(`--color-zui-${role}-${mode}`, fg);
    root.setProperty(`--color-zui-${role}-bg-${mode}`, bg);
  }
}

test("NoticeProps supports extension and forwarding through wrappers", () => {
  interface WithTracking extends NoticeProps {
    trackingId: string;
  }
  expectTypeOf<WithTracking>().toMatchTypeOf<NoticeProps>();
  type Forwarded = Omit<NoticeProps, "children"> & { children: string };
  expectTypeOf<Forwarded>().toMatchTypeOf<NoticeProps>();
  expectTypeOf<{
    tone: NoticeProps["tone"];
    children: string;
  }>().toMatchTypeOf<NoticeProps>();
  type Marked = { children: string; "data-zui-notice-kind": "input-error" };
  expectTypeOf<Marked & { tone: "error" }>().toMatchTypeOf<NoticeProps>();
  expectTypeOf<Marked & { tone: "success" }>().toMatchTypeOf<NoticeProps>();
  expectTypeOf<
    Marked & { tone: NoticeProps["tone"] }
  >().toMatchTypeOf<NoticeProps>();
  expectTypeOf<Marked>().toMatchTypeOf<NoticeProps>();
  expectTypeOf<NoticeProps["data-zui-notice-kind"]>().toEqualTypeOf<
    "input-error" | undefined
  >();
});

for (const mode of ["light", "dark"] as const) {
  test.each([
    undefined,
    "default",
    "busy",
    "info",
    "success",
    "warning",
  ] as const)(mode + " Notice ignores input-error for tone %s", (tone) => {
    const marker = "data-zui-notice-kind";
    const role = tones[tone ?? "default"];
    // A wrapper may forward the marker while the tone changes.
    mount(
      mode,
      h(Notice, { id: "result", tone, [marker]: "input-error" }, "通知"),
    );
    setErrorColors(mode);
    root.setProperty(`--color-zui-${role}-${mode}`, "#123456");
    root.setProperty(`--color-zui-${role}-bg-${mode}`, "#defabc");
    const notice = rendered.host.querySelector("#result.zui-notice")!;
    expect(notice.getAttribute("data-tone")).toBe(tone ?? "default");
    expect.soft(notice.hasAttribute(marker)).toBe(false);
    expect.soft(colors("#result")).toEqual(["#123456", "#defabc"]);
    // Hand-authored HTML must retain the same tone even with a stale marker.
    notice.setAttribute(marker, "input-error");
    expect(colors("#result")).toEqual(["#123456", "#defabc"]);
  });

  test(
    mode +
      " Notice forwards only the input-error marker and clears it on rerender",
    async () => {
      const invalid = signal(false);
      const marker = "data-zui-notice-kind";
      const props = { id: "feedback", tone: "error", urgent: true };
      mount(mode, [
        h(Show, {
          when: invalid,
          children: () =>
            h(
              Notice,
              { ...props, [marker]: "input-error", "data-extra": "ignored" },
              "整数を入力してください",
            ),
          fallback: () => h(Notice, props, "通信に失敗しました"),
        }),
        h(
          Notice,
          { id: "unknown", tone: "error", [marker]: "unknown" },
          "保存に失敗しました",
        ),
      ]);
      setErrorColors(mode);
      expect(
        rendered.host.querySelector("#unknown")!.hasAttribute(marker),
      ).toBe(false);
      expect(colors("#unknown")).toEqual(failure);
      for (const showError of [false, true, false, true]) {
        invalid.value = showError;
        await rendered.flush();
        const notices = rendered.host.querySelectorAll("#feedback.zui-notice");
        expect(notices).toHaveLength(1);
        expect(notices[0].getAttribute(marker)).toBe(
          showError ? "input-error" : null,
        );
        expect(notices[0].hasAttribute("data-extra")).toBe(false);
        expect(colors("#feedback")).toEqual(showError ? validation : failure);
      }
      expect(rendered.diagnostics).toEqual([]);
    },
  );

  test(mode + " input errors opt in independently of form layout", () => {
    mount(mode);
    setErrorColors(mode);
    rendered.host.insertAdjacentHTML(
      "beforeend",
      `<section>
        <label>コメント<textarea aria-invalid="true" aria-describedby="comment-error"></textarea></label>
        <button>追加</button>
        <div id="comment-error" class="zui-notice" data-tone="error" data-zui-notice-kind="input-error">コメントを入力してください</div>
        <label>シード<input value="abc" aria-invalid="true" aria-describedby="seed-error"></label>
        <div id="seed-error" class="zui-notice" data-tone="error" data-zui-notice-kind="input-error">整数を入力してください</div>
        <div id="request-error" class="zui-notice" data-tone="error">通信に失敗しました</div>
      </section>`,
    );
    expect.soft(colors("#comment-error")).toEqual(validation);
    expect.soft(colors("#seed-error")).toEqual(validation);
    expect(colors("#request-error")).toEqual(failure);

    // Reusing a notice for a request failure must not retain the field colors.
    rendered.host
      .querySelector("#comment-error")!
      .removeAttribute("data-zui-notice-kind");
    expect(colors("#comment-error")).toEqual(failure);
    expect(colors("#seed-error")).toEqual(validation);
  });

  test(
    mode + " semantic edits distinguish all notice tones and field validation",
    async () => {
      mount(mode);
      const form = document.querySelector(".zui-save")!;
      const field = form.querySelector("input")!;
      async function submit(title: string) {
        field.value = title;
        field.dispatchEvent(new Event("input", { bubbles: true }));
        form.dispatchEvent(
          new Event("submit", { cancelable: true, bubbles: true }),
        );
        await rendered.flush();
      }
      // The failed request stays visible alongside the next validation error.
      vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
      await submit("設定変更");
      expect(form.querySelector('[data-tone="busy"]')).toBeTruthy();
      await vi.runAllTimersAsync();
      await rendered.flush();
      await submit("");
      const pairs = Object.entries({ ...tones, field: "error" }).map(
        ([tone, role], index) => {
          const fg = "#10" + index + "abc",
            bg = "#ee" + index + "def";
          for (const [suffix, value] of [
            ["", fg],
            ["-bg", bg],
          ]) {
            const name = "--color-zui-" + role + suffix + "-" + mode;
            expect(
              config.tabs[0].tiers[0].items.some(
                (item) => item.cssVar === name,
              ),
            ).toBe(true);
            root.setProperty(name, value);
          }
          return {
            selector:
              tone === "field"
                ? "#save-error"
                : '.zui-feedback > [data-tone="' + tone + '"]',
            fg,
            bg,
          };
        },
      );
      for (const { selector, fg, bg } of pairs)
        expect.soft(colors(selector), selector).toEqual([fg, bg]);
      expect(colors(".zui-save .zui-notice:not(#save-error)")).toEqual(
        colors('.zui-feedback > [data-tone="error"]'),
      );
      expect(computed(".zui-save input").borderColor).toBe(pairs.at(-1)!.fg);
      root.setProperty("--color-zui-default", "#123456");
      root.setProperty("--color-zui-busy-bg", "#fedcba");
      expect(computed('[data-tone="default"]').color).toBe("#123456");
      expect(computed('[data-tone="busy"]').backgroundColor).toBe("#fedcba");
    },
  );

  test(
    mode + " legacy palette overrides, canonical edits and action hooks",
    () => {
      mount(mode);
      const key = "--palette-zui-orange-" + mode;
      const step = "--palette-zui-brand-" + (mode === "light" ? 4 : 3);
      const initial = mode === "light" ? "#895629" : "#ae8556";
      for (const selector of [".zui-action", ".zui-unread"])
        expect(computed(selector).backgroundColor).toBe(initial);
      root.setProperty(step, "#112233");
      for (const selector of [".zui-action", ".zui-unread"])
        expect(computed(selector).backgroundColor).toBe("#112233");
      root.setProperty(key, "#456789");
      for (const selector of [".zui-action", ".zui-unread"])
        expect.soft(computed(selector).backgroundColor).toBe("#456789");
      const action = document.querySelector<HTMLElement>(".zui-action")!;
      action.style.setProperty("--zui-action-fill", "#aabbcc");
      action.style.setProperty("--zui-action-height", "3rem");
      expect.soft(getComputedStyle(action).backgroundColor).toBe("#aabbcc");
      expect.soft(getComputedStyle(action).minBlockSize).toBe("3rem");
      action.removeAttribute("style");
      root.removeProperty(key);
      expect(computed(".zui-action").backgroundColor).toBe("#112233");
    },
  );
}

test("zdtp v3 import preserves the existing SG palette item IDs and references", () => {
  const palette = config.tabs.find((t) => t.id === "palette")!;
  for (const tier of palette.tiers)
    for (const item of tier.items)
      expect(item.id).toBe("ui-" + item.cssVar.slice(2));
  // Link normally points at a different swatch. A restored mapping must win.
  const ref = {
    tab: "palette",
    tier: "zui-brand",
    item: "ui-palette-zui-brand-4",
  };
  const { state, unknownTokens, warnings } = deserialize(
    {
      $schema: SCHEMA_V3,
      tabs: {
        palette: { "zui-brand": { "--palette-zui-brand-4": "#456789" } },
        color: { semantic: { "--color-zui-link-light": { ref } } },
      },
    },
    {},
    config,
  );
  expect(unknownTokens).toEqual([]);
  expect(warnings).toEqual([]);
  expect(state.tabs?.palette).toMatchObject({
    "zui-brand": { [ref.item]: "#456789" },
  });
  expect(state.color.semanticMappings["ui-color-zui-link-light"]).toEqual({
    ref,
  });
});
