import { names } from "./src/styleguide/inputs.mjs";

const base = "./src/styles/ui-tokens.css";

/**
 * @param {string} id
 * @param {string} label
 * @param {RegExp} pattern
 * @param {import("@takazudo/zudo-sg/config").TokenPreview} [preview]
 * @param {Omit<import("@takazudo/zudo-sg/config").HostTokenSpec, "cssVar">} [options]
 * @returns {import("@takazudo/zudo-sg/config").HostTokenGroupSpec}
 */
function group(id, label, pattern, preview, options) {
  return {
    id,
    label,
    preview,
    tokens: names
      .filter((name) => pattern.test(name))
      .map((cssVar) => ({
        cssVar,
        ...options,
      })),
  };
}

const ui = { unit: "rem", step: 0.0625 };
const pixels = { unit: "px", step: 1 };
const roles = { control: /** @type {const} */ ("text"), readonly: true };
const densities = ["compact", "standard"];

/** @satisfies {import("@takazudo/zudo-sg/config").ZudoSgComposeOptions} */
export default {
  componentsRoots: [{ dir: "ui", importBase: "../../ui" }],
  registryOut: "./src/styleguide/sg-registry.ts",
  categoryOrder: ["基本", "Navigation", "Actions", "Feedback", "Motion"],
  barrelIndex: null,
  previewStyles: "./src/styles/preview-entry.css",
  collections: { module: "./src/styleguide/collections.ts" },
  catalog: {
    title: "コンポーネント",
    intro: "操作や表示密度を、実際の部品で確認できます。",
  },
  tokens: {
    mode: /** @type {const} */ ("scoped"),
    cssFiles: [base, "./src/styles/scopes.css"],
    manifestOut: "./src/styleguide/token-manifest.ts",
    spec: {
      palette: ["neutral", "brand", "blue", "green", "gold", "red"].map(
        (name) =>
          group(
            "zui-" + name,
            name,
            new RegExp("^--palette-zui-" + name + "-[0-9]+$"),
          ),
      ),
      color: [
        group(
          "legacy",
          "旧パレット名の参照先",
          /^--palette-zui-.*-(light|dark)$/,
          undefined,
          roles,
        ),
        group("semantic", "用途別の色（明・暗）", /^--color-.*-(light|dark)$/),
        group(
          "roles",
          "テーマの参照先",
          /^--color-(?!.*-(light|dark)$)/,
          undefined,
          roles,
        ),
      ],
      spacing: [
        ...densities.map((name) =>
          group(
            "spacing-" + name,
            "UI · " + name,
            new RegExp("^--spacing-zui-ui-" + name + "-"),
            "bar",
            ui,
          ),
        ),
        group("paragraph", "本文", /^--spacing-zui-prose-/, "bar", {
          unit: "em",
          step: 0.125,
        }),
        group(
          "spacing-roles",
          "領域別の参照先",
          /^--spacing-zui-ui-(item|group|inset)$/,
          undefined,
          roles,
        ),
      ],
      font: [
        group("family", "書体", /^--font-/, "family", { control: "text" }),
        group("text", "文字サイズ", /^--text-(?!.*-heading$)/, "size", ui),
        group("heading", "本文の見出し", /^--text-zui-prose-heading$/, "size", {
          unit: "em",
          step: 0.01,
        }),
        {
          ...group("leading", "行高", /^--leading-/, "line-height", {
            valueKind: "number",
            step: 0.1,
          }),
          previewBase: "--text-zui-prose-body",
        },
      ],
      size: [
        ...densities.map((name) =>
          group(
            "size-" + name,
            "UI · " + name,
            new RegExp("^--size-zui-ui-" + name + "-"),
            "bar",
            ui,
          ),
        ),
        group("inset", "本文の内側", /^--size-zui-prose-inset$/, "bar", ui),
        group("measure", "本文の行長", /^--size-zui-prose-measure$/, "bar", {
          unit: "em",
          step: 1,
        }),
        group(
          "fixed",
          "作図・細線",
          /^--size-zui-(canvas-unit|hairline)$/,
          "bar",
          pixels,
        ),
        group("radius", "角", /^--radius-/, "radius", pixels),
        group(
          "size-roles",
          "領域・入力別の参照先",
          /^--size-zui-ui-(control|row|touch)$/,
          undefined,
          roles,
        ),
      ],
    },
  },
  zdtpApplyProxy: { tabsModule: "./src/config/preview-token-panel-tabs.ts" },
};
