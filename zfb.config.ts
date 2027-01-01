import { docsDir } from "./src/styleguide/inputs.mjs";
import { defineConfig, type WindConfig } from "@takazudo/zfb/config";
import { zudoDoc } from "@takazudo/zudo-doc/config";
import { withZudoSg } from "@takazudo/zudo-sg/config";
import zudoSgConfig from "./zudo-sg.config.mjs";

const host = withZudoSg(
  {
    ...zudoDoc({
      siteName: "zudo-webui",
      siteUrl: "https://zudo-webui.zudolab.dev",
      defaultLocale: "ja",
      themePack: "classic",
      themePacks: ["classic"],
      home: {
        introMarkdown:
          "文書を読みながら返信する画面を例に、操作の間隔や文字の大きさ、配色の決め方を紹介します。\n\n[使い方から読み始める](/docs/getting-started/)",
      },
      headerNav: [
        {
          label: "使い方",
          path: "/docs/getting-started/",
          categoryMatch: "getting-started",
        },
        {
          label: "開発基盤",
          path: "/docs/development/",
          categoryMatch: "development",
        },
        {
          label: "コンポーネント",
          path: "/components/",
          categoryMatch: "components",
        },
        { label: "デザイントークン", path: "/tokens/" },
        {
          label: "製品別の作例",
          path: "/docs/products/",
          categoryMatch: "products",
        },
      ],
      headerRightItems: [
        { type: "component", component: "theme-toggle" },
        { type: "component", component: "search" },
      ],
      trailingSlash: true,
      docsDir,
      designTokenPanel: false,
      base: "/",
      port: 4397,
      favicon: "auto",
      mermaid: false,
      strictContentBridge: true,
      dynamicPageTransition: true,
      bundleZdtp: true,
      chromeBindingsModule: "./pages/lib/_chrome-bindings.tsx",
    }),
    wind: {
      reset: "owned-v1",
      tokens: {
        colors: {
          bg: "var(--color-zui-bg)",
          fg: "var(--color-zui-fg)",
          surface: "var(--color-zui-panel)",
          border: "var(--color-zui-border)",
          muted: "var(--color-zui-muted)",
          accent: "var(--color-zui-primary)",
          "on-accent": "var(--color-zui-on-primary)",
          focus: "var(--color-zui-focus)",
        },
        spacing: {
          "ui-group": "var(--spacing-zui-ui-group)",
          "ui-item": "var(--spacing-zui-ui-item)",
          "ui-inset": "var(--spacing-zui-ui-inset)",
        },
        fontFamilies: { sans: "var(--font-zui-sans)" },
      },
      breakpoints: {
        sm: { minWidthPx: 640 },
        md: { minWidthPx: 768 },
        lg: { minWidthPx: 1024 },
        xl: { minWidthPx: 1280 },
      },
      strict: true,
      dark: false,
      utilities: { placement: "before-authored" },
      sources: { roots: ["pages", "src", "ui"] },
    } satisfies WindConfig,
  },
  zudoSgConfig,
);
export default defineConfig({
  ...host,
  plugins: [...(host.plugins ?? []), { name: "./scripts/inputs.mjs" }],
});
