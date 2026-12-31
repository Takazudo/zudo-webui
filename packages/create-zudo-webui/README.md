# @takazudo/create-zudo-webui

Node 26.15.0 と pnpm 12.29.0 を使います。公開後は次のコマンドで @takazudo/zudo-webui 0.1.0 を指定したアプリを生成できます。

```sh
pnpm dlx @takazudo/create-zudo-webui@0.1.0 "my app"
cd "my app"
mise install
mise exec -- pnpm install
mise exec -- pnpm dev
```

create-zudo-webui --help で引数を確認できます。出力先は既存の親ディレクトリの下に作る新規ディレクトリです。空でも既存のディレクトリは使えません。シンボリックリンクを経由しない場所を指定してください。CLI は依存のインストールや公開、外部への送信を行いません。

zfb 10.2.0 の zudo-wind、zudo-react、zfb-runtime 10.2.0 と共通 UI を使用します。目次の検索と右端の開閉、配色、局所的な操作密度、本文、フォームの動作は / で確認できます。メモは画面を離れると消えます。

--webui-tarball は手元の信頼できる .tgz を使って検証するための指定です。生成した package.json にその絶対パスが残ります。通常利用では省略してください。

## 公開前の検証

両方の tgz をリポジトリ外の同じ空ディレクトリに置き、そこで実行します。雛形の生成だけでは依存はインストールされません。

```sh
mkdir runner
printf '{"private":true}' >runner/package.json
pnpm --dir runner add "$PWD/takazudo-create-zudo-webui-0.1.0.tgz"
./runner/node_modules/.bin/create-zudo-webui sample --webui-tarball "$PWD/takazudo-zudo-webui-0.1.0.tgz"
cd sample
mise install
mise exec -- pnpm install
mise exec -- pnpm check
mise exec -- pnpm build
mise exec -- pnpm dev
```
