import { names } from "./src/styleguide/inputs.mjs";

const base = "./src/styles/ui-tokens.css";

/** @param {string} id @param {string} label @param {RegExp} pattern */
function group(id, label, pattern) {
  return [
    {
      id,
      label,
      tokens: names
        .filter((name) => pattern.test(name))
        .map((cssVar) => ({
          cssVar,
          control:
            id === "swatches" ? undefined : /** @type {const} */ ("text"),
        })),
    },
  ];
}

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
      palette: group("swatches", "基本色", /^--palette-/),
      color: group("roles", "用途別の色", /^--color-/),
      spacing: group("rhythm", "余白（標準）", /^--spacing-/),
      font: group("type", "書体と文字", /^--(font|text|leading)-/),
      size: group("metrics", "寸法（標準）", /^--(size|radius)-/),
    },
  },
  zdtpApplyProxy: { tabsModule: "./src/config/preview-token-panel-tabs.ts" },
};
