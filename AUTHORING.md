# 文書を追加する

`src/content/docs/` の下で目的に合う章を選ぶ。章の入口は `index.mdx`、子は同じディレクトリの MDX とする。先頭に title、description、sidebar_position を置き、表示名を短くしたい時だけ sidebar_label を足す。章内は入口を 1 として並べる。

同じ章の参照は `[配色](./colors.mdx)`、別の章は `[開発基盤](../development/index.mdx)` のように書く。部品の実演は公開パスで参照する。独自の目次は追加しない。新しい章を作る場合は zfb.config.ts の headerNav.categoryMatch と pages/lib/_chrome-bindings.tsx の sidebarsConfig のキーをディレクトリ名に合わせる。items は空配列、scopeRoot は configured とする。

## 移転表

従来の `/docs/<名前>/` からの対応。既存の全 h2 の文言とフラグメントを維持する。たとえば `/docs/layout/#tree` は `/docs/getting-started/layout/#tree` になる。移転表は scripts/routes.mjs で管理する。静的出力には Workers 用の _redirects と、単純なサーバーで使う検索対象外の転送ページを生成する。

| 名前 | 移転先 |
| --- | --- |
| getting-started、products | 従来と同じ URL。ファイルは各章の index.mdx |
| layout、colors、notifications、windows | `/docs/getting-started/<名前>/` |
| toolchain、environment、frontend、styleguide、page-transitions | `/docs/development/<名前>/` |
| preflight | `/docs/products/preflight/` |

新設は `/docs/getting-started/tokens/` と `/docs/development/`。前者は設計の解説、`/tokens/` は生成された見本と CSS の出典。SG の宣言一覧は scripts/inputs.mjs の postBuild が静的 HTML 内で見本の後ろに移す。開発サーバーでは SG の元の順になるため、読み上げ順はビルド後に確認する。

## 確認

```sh
pnpm check
pnpm exec vitest run tests/docs.test.ts
pnpm build
pnpm exec playwright test -c tests/docs.playwright.ts
pnpm exec playwright test tests/browser/doc-host.spec.ts
```

構成の原典は zudo-doc の [ナビゲーション](https://github.com/zudolab/zudo-doc/blob/main/src/content/docs-ja/getting-started/structuring-navigations.mdx) と [サイドバー](https://github.com/zudolab/zudo-doc/blob/main/src/content/docs-ja/guides/sidebar.mdx)。
設計例を変えるときは zudo-css-wisdom の [名前空間](https://github.com/Takazudo/zudo-css-wisdom/blob/main/src/content/docs-ja/design-tokens/multi-namespace-token-strategy.mdx)、[操作の余白](https://github.com/Takazudo/zudo-css-wisdom/blob/main/src/content/docs-ja/design-tokens/app-spacing-architecture.mdx)、[部品内の値](https://github.com/Takazudo/zudo-css-wisdom/blob/main/src/content/docs-ja/design-tokens/tight-token-strategy/component-tokens.mdx)、[色の三層](https://github.com/Takazudo/zudo-css-wisdom/blob/main/src/content/docs-ja/color/three-tier-color-strategy.mdx)、[単位](https://github.com/Takazudo/zudo-css-wisdom/blob/main/src/content/docs-ja/font-sizing/px-vs-rem.mdx) を参照し、実際の CSS と照合する。
