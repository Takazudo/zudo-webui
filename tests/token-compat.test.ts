import { readFileSync } from "node:fs";
import { afterEach, expect, expectTypeOf, test, vi } from "vitest";
import { h, Show, signal, type Child } from "@takazudo/zfb/zudo-react";
import {
  renderClient,
  type ClientTest,
} from "@takazudo/zfb/zudo-react/testing";
import { Notice, type NoticeProps } from "../ui/notice";
import { States, Retry } from "../ui/notice/notice.stories";
import {
  configurePanel,
  deserialize,
  SCHEMA_V2,
  SCHEMA_V3,
} from "@takazudo/zdtp";
import {
  buildFrameTokenPolicy,
  createPreviewTokenPanelConfig,
  registerPreviewIframe,
  unregisterPreviewIframe,
} from "@takazudo/zudo-sg/token-tweak";
import {
  legacyPalette,
  migratePaletteJSON,
} from "../src/config/preview-token-panel-import";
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

const swatches = {
  "--palette-zui-brand-4": "#456789",
  "--palette-zui-orange-light": "#abcdef",
};
const legacyJSON = JSON.stringify({
  $schema: SCHEMA_V3,
  tabs: { "ui-palette": { swatches } },
});

test("zdtp v3 restores both legacy and numbered swatches in the host palette", () => {
  const palette = legacyPalette;
  expect(palette.tiers.map((tier) => tier.id)).toEqual(["swatches"]);
  for (const item of palette.tiers[0].items)
    expect(item.id).toBe("ui-" + item.cssVar.slice(2));
  const { state, unknownTokens, warnings } = deserialize(
    JSON.parse(legacyJSON),
    {},
    { ...config, tabs: [palette], applySink: undefined },
  );
  expect(unknownTokens).toEqual([]);
  expect(warnings).toEqual([]);
  expect(state.tabs?.["ui-palette"]).toMatchObject({
    swatches: {
      "ui-palette-zui-brand-4": "#456789",
      "ui-palette-zui-orange-light": "#abcdef",
    },
  });
});

function mixedJSON(schema: string, raw = schema === SCHEMA_V2) {
  const group = (id: string) => (raw ? "raw" : id);
  return JSON.stringify({
    $schema: schema,
    tabs: {
      "ui-color": {
        [group("roles")]: {
          "--color-zui-primary-light": "#112233",
          "--color-zui-link-light": "var( --palette-zui-orange-light )",
          "--color-zui-link-dark": "var(--palette-zui-orange-dark, red)",
        },
      },
      "ui-spacing": {
        [group("rhythm")]: { "--spacing-zui-ui-compact-inset": "2rem" },
      },
      "ui-font": { [group("type")]: { "--text-zui-ui-label": "1rem" } },
      "ui-size": {
        [group("metrics")]: { "--size-zui-ui-compact-control": "3rem" },
      },
      "ui-palette": {
        [group("swatches")]: {
          ...swatches,
          "--palette-zui-orange-dark": "#bccdee",
        },
      },
    },
  });
}

test.each([
  { name: "both old swatches", text: legacyJSON, mixed: false },
  { name: "mixed v2 raw", text: mixedJSON(SCHEMA_V2), mixed: true },
  { name: "mixed v3 raw", text: mixedJSON(SCHEMA_V3, true), mixed: true },
  { name: "mixed v3 groups", text: mixedJSON(SCHEMA_V3), mixed: true },
])(
  "preview Load restores $name without writing aliases",
  { timeout: 20000 },
  async ({ name, text, mixed }) => {
    const frame = document.createElement("iframe");
    // Capture the real SG bridge messages without loading an iframe in happy-dom.
    const messages = vi.fn();
    Object.defineProperty(frame, "contentWindow", {
      value: { postMessage: messages },
    });
    registerPreviewIframe(frame);
    // Give each real panel independent storage, including the pre-Load check.
    const panel = configurePanel({
      ...config,
      storagePrefix: config.storagePrefix + "-" + name.replaceAll(" ", "-"),
    });
    function applied() {
      const result = new Map<string, string>();
      for (const [message] of messages.mock.calls) {
        if (message.type === "apply-css-vars") {
          for (const [name, value] of message.vars) result.set(name, value);
        } else if (message.type === "clear-css-vars") {
          for (const name of message.names) result.delete(name);
        }
      }
      return result;
    }
    try {
      panel.open();
      const find = (selector: string) => {
        const el = document.querySelector<HTMLElement>(selector);
        if (!el) throw Error("Missing panel element: " + selector);
        return el;
      };
      await vi
        .waitFor(() => find('[data-zdtp-action="import"]'))
        .then((button) => button.click());
      const input = (await vi.waitFor(() =>
        find('dialog[data-design-token-panel-modal-variant="import"] textarea'),
      )) as HTMLTextAreaElement;
      input.value = text;
      input.dispatchEvent(new Event("input", { bubbles: true }));
      const load = await vi.waitFor(() => {
        const button = Array.from(
          input
            .closest("dialog")!
            .querySelectorAll<HTMLElement>('[role="button"]'),
        ).find(
          (b) =>
            b.textContent?.trim() === "Load" ||
            b.getAttribute("aria-label") === "Load",
        );
        if (!button) throw Error("Load unavailable");
        return button;
      });
      expect(applied().get("--palette-zui-brand-4")).not.toBe("#456789");
      load.click();
      await vi.waitFor(() =>
        expect(applied().get("--palette-zui-brand-4")).toBe("#456789"),
      );
      const loaded = applied();
      expect(loaded.get("--color-zui-primary-light")).toBe(
        mixed ? "#112233" : "#abcdef",
      );
      if (mixed) {
        expect(loaded.get("--color-zui-link-light")).toBe("#abcdef");
        expect(loaded.get("--color-zui-link-dark")).toBe("#bccdee");
        expect(loaded.has("--palette-zui-orange-dark")).toBe(false);
        expect(loaded.get("--spacing-zui-ui-compact-inset")).toBe("2rem");
        expect(loaded.get("--text-zui-ui-label")).toBe("1rem");
        expect(loaded.get("--size-zui-ui-compact-control")).toBe("3rem");
      }
      expect(loaded.get("--color-zui-unread-light")).toBe("#abcdef");
      expect(loaded.has("--palette-zui-orange-light")).toBe(false);
      expect(loaded.has("--color-zui-primary")).toBe(false);
      expect(loaded.has("--spacing-zui-ui-inset")).toBe(false);
      expect(loaded.has("--size-zui-ui-control")).toBe(false);
    } finally {
      panel.destroy();
      unregisterPreviewIframe(frame);
      config.applySink!.clear([...applied().keys()]);
    }
  },
);

test("v2 raw and v3 swatches migrate through the 143 live targets", () => {
  const policy = buildFrameTokenPolicy({ tabs, variants });
  expect(policy).toEqual({ allow: expect.any(Array) });
  const editable = variants.filter((v) => !v.readonly).map((v) => v.cssVar);
  expect(editable).toHaveLength(143);
  expect(policy).toEqual({ allow: editable });
  for (const text of [
    legacyJSON,
    JSON.stringify({
      $schema: SCHEMA_V2,
      tabs: { "ui-palette": { raw: swatches } },
    }),
  ]) {
    const upgraded = migratePaletteJSON(text);
    expect(migratePaletteJSON(upgraded)).toBe(upgraded);
    const { state, unknownTokens, warnings } = deserialize(
      JSON.parse(upgraded),
      {},
      config,
    );
    expect(unknownTokens).toEqual([]);
    expect(warnings).toEqual([]);
    expect(state.tabs?.palette).toEqual({
      "zui-brand": { "ui-palette-zui-brand-4": "#456789" },
    });
    expect(state.color.semanticMappings).toEqual({
      "ui-color-zui-primary-light": { literal: "#abcdef" },
      "ui-color-zui-unread-light": { literal: "#abcdef" },
    });
  }
});

test("modern overrides win, unknown names remain visible and unrelated inputs are untouched", () => {
  const doc = JSON.parse(legacyJSON);
  doc.tabs["ui-palette"].swatches["--unknown"] = "#777777";
  doc.tabs.palette = { "zui-brand": { "--palette-zui-brand-4": "#123456" } };
  doc.tabs.color = {
    semantic: { "--color-zui-primary-light": { literal: "#abcd00" } },
  };
  const converted = JSON.parse(migratePaletteJSON(JSON.stringify(doc)));
  expect(converted.tabs["ui-palette"]).toEqual({
    swatches: { "--unknown": "#777777" },
  });
  expect(converted.tabs.palette).toEqual(doc.tabs.palette);
  expect(converted.tabs.color.semantic).toEqual({
    "--color-zui-primary-light": { literal: "#abcd00" },
    "--color-zui-unread-light": { literal: "#abcdef" },
  });
  for (const text of [
    legacyJSON.slice(0, -1),
    legacyJSON.replace(SCHEMA_V3, "other"),
    JSON.stringify({ $schema: SCHEMA_V3, tabs: { palette: doc.tabs.palette } }),
  ])
    expect(migratePaletteJSON(text)).toBe(text);
  const input = document.createElement("textarea");
  document.body.append(input);
  try {
    input.value = legacyJSON;
    input.dispatchEvent(new Event("input", { bubbles: true }));
    expect(input.value).toBe(legacyJSON);
  } finally {
    input.remove();
  }
});

test("all 46 exported alias defaults restore their 72 live references", () => {
  const old = Object.fromEntries(
    variants
      .filter((v) => v.group === "legacy")
      .map((v) => [v.cssVar, v.value]),
  );
  expect(Object.keys(old)).toHaveLength(46);
  const migrated = migratePaletteJSON(
    JSON.stringify({
      $schema: SCHEMA_V2,
      tabs: { "ui-palette": { raw: old } },
    }),
  );
  const { state, warnings, unknownTokens } = deserialize(
    JSON.parse(migrated),
    {},
    config,
  );
  expect(warnings).toEqual([]);
  expect(unknownTokens).toEqual([]);
  expect(Object.keys(state.color.semanticMappings)).toHaveLength(72);
  expect(state.color.semanticMappings).toEqual(
    config.tabs[0].colorExtras!.semanticDefaults,
  );
});

test("legacy non-palette tabs migrate alone and only in their writable category", () => {
  const blocked = {
    "--spacing-zui-ui-inset": "8rem",
    "--size-zui-ui-compact-control": "9rem",
    "--unknown": "1px",
  };
  const input = JSON.stringify({
    $schema: SCHEMA_V2,
    tabs: {
      "ui-spacing": {
        raw: { ...blocked, "--spacing-zui-ui-compact-inset": "2rem" },
      },
      "ui-size": { raw: { "--size-zui-ui-touch": "2px" } },
      "ui-color": {
        raw: {
          "--color-zui-primary": "red",
          "--color-zui-link-dark": "var(--palette-zui-brand-4)",
        },
      },
      "ui-text": { raw: { "--text-zui-ui-label": "1rem" } },
    },
  });
  const migrated = migratePaletteJSON(input);
  expect(migratePaletteJSON(migrated)).toBe(migrated);
  const output = JSON.parse(migrated);
  expect(output.tabs).toEqual({
    "ui-spacing": { raw: blocked },
    "ui-size": { raw: { "--size-zui-ui-touch": "2px" } },
    "ui-color": { raw: { "--color-zui-primary": "red" } },
    spacing: { raw: { "--spacing-zui-ui-compact-inset": "2rem" } },
    font: { raw: { "--text-zui-ui-label": "1rem" } },
    color: {
      semantic: {
        "--color-zui-link-dark": {
          ref: {
            tab: "palette",
            tier: "zui-brand",
            item: "ui-palette-zui-brand-4",
          },
        },
      },
    },
  });
});

test.each([SCHEMA_V2, SCHEMA_V3])(
  "%s preserves whole CSS swatch references and keeps explicit roles ahead of aliases",
  (schema) => {
    const doc = JSON.parse(mixedJSON(schema));
    const roles = doc.tabs["ui-color"][schema === SCHEMA_V2 ? "raw" : "roles"];
    Object.assign(roles, {
      "--color-zui-primary-light": "var( --palette-zui-orange-light )",
      "--color-zui-primary-dark": "var(--palette-zui-orange-dark, red)",
      "--color-zui-unread-light": "var(--palette-zui-orange-light)",
      "--color-zui-link-light":
        "VAR(\n--palette-zui-orange-light\t, var(--other, rgb(1, 2, 3)))",
      "--color-zui-link-dark": "var(--palette-zui-orange-dark,)",
      "--color-zui-focus-dark": "var( --palette-zui-brand-4, blue )",
      "--color-zui-focus-light":
        schema === SCHEMA_V2
          ? "#223344"
          : "var(--palette-zui-orange-dark, #000)",
    });
    if (schema === SCHEMA_V3)
      doc.tabs.color = {
        semantic: { "--color-zui-focus-light": { literal: "#223344" } },
      };
    const migrated = migratePaletteJSON(JSON.stringify(doc));
    expect(migratePaletteJSON(migrated)).toBe(migrated);
    const { state, warnings, unknownTokens } = deserialize(
      JSON.parse(migrated),
      {},
      config,
    );
    expect(warnings).toEqual([]);
    expect(unknownTokens).toEqual([]);
    expect(state.color.semanticMappings).toMatchObject({
      "ui-color-zui-primary-light": { literal: "#abcdef" },
      "ui-color-zui-primary-dark": { literal: "#bccdee" },
      "ui-color-zui-unread-light": { literal: "#abcdef" },
      "ui-color-zui-link-light": { literal: "#abcdef" },
      "ui-color-zui-link-dark": { literal: "#bccdee" },
      "ui-color-zui-focus-light": { literal: "#223344" },
      "ui-color-zui-focus-dark": {
        ref: {
          tab: "palette",
          tier: "zui-brand",
          item: "ui-palette-zui-brand-4",
        },
      },
    });
    expect(state.tabs?.palette).toEqual({
      "zui-brand": { "ui-palette-zui-brand-4": "#456789" },
    });
  },
);

test("invalid, unknown and compound expressions never become a single swatch", () => {
  const doc = JSON.parse(mixedJSON(SCHEMA_V3));
  for (const value of [
    "var(--palette-zui-orange-light extra)",
    "var(--palette-zui-orange-light, /* unclosed)",
    "var(\u00a0--palette-zui-orange-light)",
    "var(--palette-zui-orange-light, rgb(1,2,3)",
    "var(--palette-zui-orange-light, red) var(--other)",
    "var(--palette-zui-orange-light, red; blue)",
    "var(--palette-zui-orange-light, 'unclosed)",
    "var(--palette-zui-Orange-light, red)",
    "var(--unknown, var(--palette-zui-orange-light))",
    "color-mix(in srgb, var(--palette-zui-orange-light), white)",
  ]) {
    doc.tabs["ui-color"].roles["--color-zui-primary-light"] = value;
    const output = JSON.parse(migratePaletteJSON(JSON.stringify(doc)));
    expect(output.tabs.color.semantic["--color-zui-primary-light"]).toEqual({
      literal: value,
    });
  }
});

test("current-format overrides win over explicit old roles and alias fallbacks", () => {
  const doc = JSON.parse(mixedJSON(SCHEMA_V3));
  doc.tabs["ui-color"].roles["--color-zui-link-light"] =
    "var(--palette-zui-orange-light)";
  doc.tabs.color = {
    semantic: { "--color-zui-primary-light": { literal: "#445566" } },
  };
  doc.tabs.font = { raw: { "--text-zui-ui-label": "1.25rem" } };
  doc.tabs.spacing = {
    "spacing-compact": { "--spacing-zui-ui-compact-inset": "4rem" },
  };
  doc.tabs.size = { raw: { "--size-zui-ui-compact-control": "5rem" } };
  const output = JSON.parse(migratePaletteJSON(JSON.stringify(doc)));
  expect(output.tabs.color.semantic).toEqual({
    "--color-zui-primary-light": { literal: "#445566" },
    "--color-zui-link-light": { literal: "#abcdef" },
    "--color-zui-primary-dark": { literal: "#bccdee" },
    "--color-zui-unread-dark": { literal: "#bccdee" },
    "--color-zui-link-dark": { literal: "#bccdee" },
    "--color-zui-unread-light": { literal: "#abcdef" },
  });
  for (const id of ["font", "spacing", "size"])
    expect(output.tabs[id]).toEqual(doc.tabs[id]);
});

test("legacy raw defaults round-trip all 143 writable names through ZDTP", () => {
  const input: Record<string, { raw: Record<string, string> }> = {};
  for (const v of variants.filter((v) => !v.readonly)) {
    (input["ui-" + v.category] ??= { raw: {} }).raw[v.cssVar] = v.value;
  }
  const migrated = migratePaletteJSON(
    JSON.stringify({ $schema: SCHEMA_V2, tabs: input }),
  );
  const { state, warnings, unknownTokens } = deserialize(
    JSON.parse(migrated),
    {},
    config,
  );
  expect(warnings).toEqual([]);
  expect(unknownTokens).toEqual([]);
  expect(state.color.semanticMappings).toEqual(
    config.tabs[0].colorExtras!.semanticDefaults,
  );
  for (const tab of config.tabs) {
    if (tab.id === "color") continue;
    for (const tier of tab.tiers)
      for (const item of tier.items) {
        const slice =
          tab.id === "palette"
            ? state.tabs?.palette?.[tier.id]
            : tab.id === "spacing"
              ? state.spacing
              : tab.id === "font"
                ? state.typography
                : state.size;
        expect(slice?.[item.id], item.cssVar).toBe(
          input["ui-" + tab.id].raw[item.cssVar],
        );
      }
  }
});
