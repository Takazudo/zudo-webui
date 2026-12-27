# zudo-webui

日本語の UI リファレンスです。「淡い灰」のライトとダーク、領域ごとの密度、本文内の UI を実際の画面で確認できます。

## Local checks

Use mise with the committed pins. The private host needs no environment secrets. The project uses the default create-zudo-sg 0.5.9 scaffold, zfb and its runtime and Markdown WASM at 10.2.0, zudo-doc 19.3.1, SG 0.16.7, zdtp 0.12.0 and zudo-icons 0.3.0.

```sh
mise install
mise exec -- pnpm install --frozen-lockfile
mise exec -- pnpm gen-registry
mise exec -- pnpm gen-token-manifest
mise exec -- pnpm check
mise exec -- pnpm test
mise exec -- pnpm build
mise exec -- pnpm check:links
mise exec -- pnpm exec playwright install chromium --only-shell
mise exec -- pnpm test:e2e
```

Use `mise exec -- pnpm dev` on port 4397. Playwright serves the completed dist on loopback port 4398 with Python 3. Rebuild after source changes. The PR matrix runs unit and type checks, links, and Chromium in separate jobs. Each entry point regenerates its inputs. CI compares the four generated outputs byte for byte. Restart dev after adding a story or stylesheet.

| Route | Surface |
| --- | --- |
| / | Host with a compact → prose → standard sample |
| /docs/getting-started/ | Guide from zudo-doc |
| /components/ | SG catalog |
| /components/density/ | Density workbench |
| /components/preview/?slug=density&variant=Nested | SG frame with an SSR shell and hydrated story |
| /tokens/ | Declared defaults |
| /404.html | Static error document |
| /zudo-ui.css | Standalone component CSS |

## Integration contract

Keep route ownership in the packages. The host uses zfb's zudo-react runtime and strict Wind scanning across pages, src and ui, with the owned-v1 reset. The doc panel stays off. The SG preview panel uses the registered body-end bootstrap and manifest tabs. All package routes use the same chrome bindings. The host guide in src/config/docs is active until the chapter owner supplies src/content/docs, which must include getting-started.mdx.

Add each component in its own ui subdirectory with a unique slug. Use `ui/tree*/`, `ui/button*/`, `ui/notice*/`, `ui/dialog*/`, `ui/icons*/` and `ui/motion*/` independently. The story file ends in .stories.tsx, with a default StoryMeta and named Story exports. The density story is a working example. All CSS under ui is discovered in sorted relative order. Keep selectors local to the component, and avoid duplicate imports. No owner edits a shared barrel or generated file. Add unit tests in tests or ui and Playwright specs in tests/browser.

Import src/styles/public.css after generation, or use dist/zudo-ui.css in a separate app. It includes base tokens, local scopes and discovered component rules. It omits resets, Wind utilities, documentation chrome and font files. Load your own Noto Sans, Noto Sans JP and Jost variable faces or import src/styles/fonts.css with Fontsource support. Locally installed Futura takes priority for Latin headings. The global site bundle emits the fonts once for both host and frame. The separate preview CSS uses the same public input. Wind utilities used in application code need to be compiled by the consuming project.

```html
<link rel="stylesheet" href="/zudo-ui.css">
<section class="zui-ui" data-density="compact">
  <a class="zui-action" href="/tokens/">トークンを見る</a>
  <article class="zui-prose">
    <p>本文</p>
    <div data-density="standard">
      <a class="zui-action" href="/components/">一覧</a>
    </div>
  </article>
</section>
```

Use **system**, **light** or **dark**. The root shares the doc preference key `zudo-doc-theme` and follows the OS by default. A local data-theme sets color-scheme. The standalone production preview receives a small pre-paint script and Japanese language attribute during build. After hydration SG handles live theme changes and its own frame overrides. A native dialog retains scope in its original subtree. For a portal mounted elsewhere, call `const dispose = bindPortalScope(opener, container)` from src/config/portal.ts before opening. Call `dispose()` on close. For an app-owned same-origin frame use its documentElement as the container after load and dispose before navigation.

## B tokens

Use --palette-zui-* for raw light and dark swatches, --color-zui-* for semantic roles, and component variables on the element using them. For example, bind a row's min-block-size to max(var(--size-zui-ui-row), var(--size-zui-ui-touch)) on that row. Avoid inherited aliases computed above a local override. The strict manifest reads only ui-tokens.css. Its displayed defaults describe standard density. Compact overrides, restored standard values and the coarse pointer floor live in scopes.css until scoped manifests are available.

| At a 16px user root | Compact | Standard |
| --- | --- | --- |
| Label | 14px | 14px |
| Minimum action / row | 28 / 32px | 36 / 40px |
| Item / group / inset | 4 / 8 / 12px | 6 / 12 / 16px |
| Prose | 17px × 1.8 | 17px × 1.8 |

Root text stays at 100%. The document, physical canvas unit and 1em paragraph gap are independent of density. Use square surfaces and rows, 4px for independent actions, and a 44px floor for coarse input. Hairlines are decorative. Use field-border for essential boundaries and focus for focus rings. Pair notice state with words and an accessible announcement. Use on-unread over unread and omit the count when zero.

Import Rounded leaves by semantic ID, e.g. `@takazudo/zudo-icons/styles/rounded/icons/book-open` (default), and `toSVG` from `@takazudo/zudo-icons/svg`. The host wraps decorative currentColor SVG in .zui-symbol with em dimensions and visible text. Give icon-only buttons an accessible name.
