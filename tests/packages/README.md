# 配布物の検証

Linux で Node 26.15.0 / pnpm 12.29.0、tar、Playwright の Chromium を用意します。ルートの scripts に追加する入口は次の 2 件です。

```json
{
  "build:packages": "pnpm generate && pnpm build:css && node scripts/build-packages.mjs",
  "test:packages": "node scripts/test-packages.mjs --reference"
}
```

ワークスペースに登録する場合は packages/webui と packages/create-zudo-webui の 2 件に限定し、ルートは private のまま lock を更新します。雛形は独立したプロジェクトです。追加のルート依存はありません。

```sh
pnpm install --frozen-lockfile
pnpm --dir tests/consumers install --frozen-lockfile
pnpm --dir tools/deploy install --frozen-lockfile
pnpm exec playwright install --with-deps chromium --only-shell
pnpm build
pnpm build:packages
pnpm test:packages
```

pnpm build は比較対象の /components/tree/、/components/density/、/examples/doc/ を生成します。サイトを生成しない単体確認では、build:packages の後で node scripts/test-packages.mjs を直接実行できます。環境で用意した Chromium を使う場合は PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH に実行ファイルを指定します。

テストは両方の tar を作り、展開先での再梱包と SHA-256 の一致を検査します。別々のディレクトリで CLI と生成アプリと TypeScript 利用者をインストールします。CSS は tar から直接読み込みます。スクリーンショットと実測値は test-results/packages に出力します。明暗、幅ごとに app と tree / density / doc の組を目視でも比較します。large は基準文字 24px、コンパクト、本文 150% の状態です。空の検索結果、入力エラー、保存ダイアログも撮影します。

配布用 tgz を残す場合は build:packages の後で実行します。公開処理はありません。

```sh
mkdir -p test-results/tarballs
pnpm --dir packages/webui pack --pack-destination "$PWD/test-results/tarballs"
pnpm --dir packages/create-zudo-webui pack --pack-destination "$PWD/test-results/tarballs"
```
