# @takazudo/zudo-webui

Node 26.15.0 と pnpm 12.29.0 で検証。zudo-react 用の ESM と型、単体で使える CSS を収録しています。UI は @takazudo/zudo-icons 0.3.0 に依存します。zfb と zfb-runtime はアプリと共有する peer です。

公開後はアプリで次を実行します。

```sh
pnpm add @takazudo/zudo-webui@0.1.0 @takazudo/zfb@10.2.0 @takazudo/zfb-runtime@10.2.0
```

```tsx
import { Button, Tree, Dialog, openDialog, Notice, installMotion, bindPortalScope } from "@takazudo/zudo-webui";
import { Icon, type IconName } from "@takazudo/zudo-webui/icons";
```

TypeScript の moduleResolution は Bundler、jsx は react-jsx、jsxImportSource は @takazudo/zfb/zudo-react にします。操作する部品は Island 内に配置します。

```css
@import "@takazudo/zudo-webui/style.css";
```

style.css はトークン込みの全体です。トークンと領域の指定だけなら tokens.css に替えます。data-theme は system / light / dark、data-density は compact / standard、本文には .zui-prose を指定します。素の HTML ではパッケージ内の dist/style.css を公開ディレクトリへコピーし link で読み込めます。リセットやフォントファイルは含みません。必要ならアプリ側で次のように用意します。

```css
@font-face {
  font-family: "Noto Sans JP Variable";
  src: url("/fonts/noto-sans-jp.woff2") format("woff2");
  font-weight: 100 900;
  font-display: swap;
}
```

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
