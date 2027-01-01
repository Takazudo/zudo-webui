# zudo-webui

日本語の UI リファレンスです。「淡い灰」のライトとダーク、領域ごとの密度、本文内の UI を実際の画面で確認できます。

## 公開前に配布物から試す

Node.js 26.15.0 と pnpm 12.29.0 を使う。ホストのルートで依存を導入し、リポジトリの外に作る専用の一時ディレクトリへ、ライブラリと雛形作成コマンドを別々に梱包する。

```sh
pnpm install --frozen-lockfile
pnpm build:packages
trial=$(mktemp -d)
pnpm --dir packages/webui pack --pack-destination "$trial"
pnpm --dir packages/create-zudo-webui pack --pack-destination "$trial"
cd "$trial"
mkdir runner
printf '{"private":true}' > runner/package.json
pnpm --dir runner add "$trial/takazudo-create-zudo-webui-0.1.0.tgz"
./runner/node_modules/.bin/create-zudo-webui sample --webui-tarball "$trial/takazudo-zudo-webui-0.1.0.tgz"
cd sample
pnpm install
pnpm check
pnpm build
pnpm dev
```

端末に表示された URL を開く。終了は Ctrl+C。手元での検証用に生成したアプリはライブラリの絶対パスを参照するため、検証中は一時ディレクトリを残す。このパスを製品に持ち込まない。

## 正式公開後に使う

両パッケージの公開が確認できたら、新規アプリでは既存ディレクトリと重ならない名前を指定する。

```sh
pnpm create @takazudo/zudo-webui my-app
cd my-app
pnpm install
pnpm check
pnpm build
pnpm dev
```

既存アプリでは次のコマンドでライブラリを追加する。部品を使う場合は zfb と zfb-runtime を 10.2.0 に揃える。

```sh
pnpm add @takazudo/zudo-webui
```

共通 CSS は `@takazudo/zudo-webui/style.css` を一度読み込む。トークンだけなら `@takazudo/zudo-webui/tokens.css` を選ぶ。部品と型は `@takazudo/zudo-webui`、アイコンは `@takazudo/zudo-webui/icons` から読み込む。

## Local checks

Use mise with the committed pins. The private host needs no environment secrets. The site at https://zudo-webui.zudolab.dev/ uses the create-zudo-sg 0.5.10 toolchain, zfb and its runtime and Markdown WASM at 10.2.0, zudo-doc 19.3.1, SG 0.16.8, zdtp 0.12.0 and zudo-icons 0.3.0.

```sh
mise install
mise exec -- pnpm install --frozen-lockfile
mise exec -- pnpm --dir tests/consumers install --frozen-lockfile
mise exec -- pnpm --dir tools/deploy install --frozen-lockfile
mise exec -- pnpm gen-registry
mise exec -- pnpm gen-token-manifest
mise exec -- pnpm check
mise exec -- pnpm test
mise exec -- pnpm build
mise exec -- pnpm check:links
mise exec -- node scripts/check-assets.mjs
ZUI_TEST_DIST_CSS=1 mise exec -- pnpm exec vitest run tests/token-compat.test.ts
mise exec -- pnpm exec playwright install --with-deps chromium --only-shell
mise exec -- pnpm build:packages
mise exec -- pnpm test:packages
mise exec -- pnpm test:e2e
mise exec -- pnpm exec playwright test -c tests/docs.playwright.ts
mise exec -- pnpm exec playwright test -c tests/examples.playwright.ts
```

Use `mise exec -- pnpm dev` on port 4397. Playwright serves the completed dist on loopback port 4398 with Python 3. Rebuild after source changes. CI runs unit and type checks, a production crawl and three Chromium suites against the built files. See [DEPLOY.md](DEPLOY.md) for the isolated dry run and production gates. Each entry point regenerates its inputs. CI compares the four generated outputs byte for byte. Restart dev after adding a story or stylesheet.

| Route | Surface |
| --- | --- |
| / | zudo-doc home |
| /docs/getting-started/ | Guide from zudo-doc |
| /components/ | SG catalog |
| /components/density/ | Density workbench |
| /components/preview/?slug=density&variant=Nested | SG frame with an SSR shell and hydrated story |
| /tokens/ | Defaults and scoped CSS declarations |
| /collections/zudo-icons/ | Rounded semantic IDs and deep links such as #item-success |
| /docs/development/ | 開発基盤。ページ遷移の章から公式サンプルと3件のデモへ移動 |
| /docs/products/ | 製品別の作例。旧 /examples/ から転送 |
| /examples/{doc,team,pattern,plan}/ | Doc Cloud, Team Posts, Pattern Gen and Website Planner |
| /404.html | Static error document |
| /zudo-ui.css | Standalone component CSS |

## Integration contract

Keep route ownership in the packages. The host uses zfb's zudo-react runtime and strict Wind scanning across pages, src and ui, with the owned-v1 reset. The doc panel stays off. The SG preview panel uses the registered body-end bootstrap and manifest tabs. All package routes use the same chrome bindings. The home and sidebars use the chapters under src/content/docs. See [AUTHORING.md](AUTHORING.md) for legacy bookmarks. The host installs one persistent motion island. Examples use independent local state and normal page navigation.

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

Use --palette-zui-* for raw light and dark swatches, --color-zui-* for semantic roles, and component variables on the element using them. For example, bind a row's min-block-size to max(var(--size-zui-ui-row), var(--size-zui-ui-touch)) on that row. Avoid inherited aliases computed above a local override. The scoped manifest reads both ui-tokens.css and scopes.css. Its unconditional defaults describe standard density. The dashboard also lists compact overrides, restored standard values and the coarse pointer floor. Multi-scope names are read-only in the preview.

| At a 16px user root | Compact | Standard |
| --- | --- | --- |
| Label | 14px | 14px |
| Minimum action / row | 28 / 32px | 36 / 40px |
| Item / group / inset | 4 / 8 / 12px | 6 / 12 / 16px |
| Prose | 17px × 1.8 | 17px × 1.8 |

Root text stays at 100%. The document, physical canvas unit and 1em paragraph gap are independent of density. Use square surfaces and rows, 4px for independent actions, and a 44px floor for coarse input. Hairlines are decorative. Use field-border for essential boundaries and focus for focus rings. Pair notice state with words and an accessible announcement. Use on-unread over unread and omit the count when zero.

Import Rounded leaves by semantic ID, e.g. `@takazudo/zudo-icons/styles/rounded/icons/book-open` (default), and `toSVG` from `@takazudo/zudo-icons/svg`. The host wraps decorative currentColor SVG in .zui-symbol with em dimensions and visible text. Give icon-only buttons an accessible name.


## 公開 UI の使い方

ルートはリファレンスをビルドする private ホストです。配布対象は packages/webui と packages/create-zudo-webui です。どちらもホストの依存でビルドし、個別に pack します。サイトの配信物に tarball は含めません。CSS 単体ではビルド後の `dist/zudo-ui.css` も使えます。

```tsx
import { Button, Tree, treeAncestors } from "@takazudo/zudo-webui";
import { signal } from "@takazudo/zfb/zudo-react";

export function Guide() {
  const nodes = [{ id: "guide", label: "使い方", children: [
    { id: "layout", label: "組版", href: "/docs/getting-started/layout/" },
  ] }];
  const current = signal<string | null>("layout");
  const expanded = signal(treeAncestors(nodes, current.value));
  return <section data-density="compact">
    <Tree id="guide-index" label="目次" nodes={nodes}
      currentId={current} expandedIds={expanded}
      onExpandedChange={ids => { expanded.value = ids; }}
      onActivate={node => { current.value = node.id; }} />
    <Button icon="copy" on:click={() => navigator.clipboard.writeText(location.href)}>
      リンクをコピー
    </Button>
  </section>;
}
```

- `.zui-tree` は名前付きの nav と入れ子のリストを使います。`.zui-tree-row` 内のページリンクと `.zui-tree-toggle` は兄弟です。開閉ボタンには操作名、aria-controls、aria-expanded を付けます。ページのないフォルダーでは `.zui-tree-folder` を行全体に使います。末端には開閉を付けません。現在のページは aria-current="page" で示します。[キーボードと検索の仕様](ui/tree/README.md)も確認してください。
- `.zui-button` は type="button" のボタンです。data-tone は primary、secondary、destructive から選びます。処理中は disabled と aria-busy を設定し、進行中の操作を文言で示します。図柄は aria-hidden にし、図柄だけの操作には名前を付けます。
- [独立した利用例](tests/consumers/)では同じマークアップと CSS を React と Preact で検証します。React は SG の外部プレビューと通信します。文書エンジンの peer 依存はインストールせず、バンドルにも含まれないことを検査します。テスト用の画面は配信物に含めません。
