# Tree

階層のあるページ一覧を、名前付きの `nav` と入れ子のリストで表示します。スタイルはホストの生成対象です。別のアプリでは `zudo-ui.css` とホストと同じフォントを読み込みます。

## ページから使う

```tsx
import { TreeIsland } from "./ui/tree/tree-island";

<TreeIsland
  id="help"
  label="ヘルプ"
  nodes={[{
    id: "start", label: "導入",
    children: [{ id: "usage", label: "使い方", href: "/docs/getting-started/" }],
  }]}
  initialId="usage"
  density="compact"
/>
```

この例ではサーバーがすべてのリンクを出力します。読み込み後に検索と開閉を有効にし、現在のページまでの祖先と `initiallyOpen` に渡した枝を開きます。アプリ側にすでに Island があれば、内側では次の制御版を使います。

## アプリの状態と連動させる

```tsx
import { signal } from "@takazudo/zfb/zudo-react";
import { Tree, treeAncestors, type TreeNode } from "./ui/tree";

function Navigation({ nodes, pageId }: { nodes: TreeNode[]; pageId: string }) {
  const current = signal<string | null>(pageId);
  const expanded = signal(treeAncestors(nodes, pageId));
  const query = signal("");
  return (
    <>
      <input type="search" aria-label="ページを検索"
        on:input={e => { query.value = e.currentTarget.value; }} />
      <Tree id="manual" label="マニュアル" nodes={nodes}
        currentId={current} expandedIds={expanded} query={query}
        onExpandedChange={next => { expanded.value = next; }}
        onActivate={node => { current.value = node.id; }} />
    </>
  );
}
```

- `id` はページ内で、各ノードの `id` は一覧内で一意にします。表示名や並び順から作らず、SSR とクライアントで同じ値を渡します。ノード構成はマウント時に確定し、現在位置、検索語、開いている枝はシグナルを介して更新できます。
- `label` は表示名です。`icon` には Rounded の個別モジュールから読み込んだアイコンを渡せます。
- 子があり `href` があると、ページのリンクと右端の開閉ボタンが並びます。移動先がないフォルダーは行全体で開閉します。子を省略した場合と空配列の場合は末端です。末端に移動先がなければ項目名が選択ボタンになります。
- `onActivate(node, event)` は通常の選択で呼ばれます。リンクの遷移をアプリが引き受ける場合は `event.preventDefault()` を呼びます。開閉では呼ばれません。現在位置にはページを指定します。
- `onExpandedChange` は新しい集合を渡します。折りたたんだ枝の子孫の状態を保持します。検索中の折りたたみは一時的で、検索を消すと元に戻ります。
- Tab は表示中の操作を順にたどります。Enter は選択または開閉、Space はボタンの実行です。上下は表示中の行、Home と End は先頭と末尾に移ります。右は展開または子へ、左は折りたたみまたは親へ移動します。

## 表示を比べる

`/components/tree/` で 4 例を確認できます。`ui/tree/tree-example` の `TreePair` は同じ項目を別々の状態で表示します。例の `#guide/bass` は片方だけの子を開きます。

見本の固定行高を、各領域の行トークンに置き換えています。基準 16px で最小行高はコンパクト 32px、標準 40px です。開閉の枠は 1.5rem 四方で、粗いポインターでは最低 44px を確保します。長い項目では先頭行を基準に枠と破線を揃えます。現在位置の背景と、フォーカスの輪郭は独立しています。図の接続線やアプリ固有の件数、区切りはこの部品の外で扱います。

### 狭い領域への埋め込み

一覧自体の幅が 12rem 未満なら装飾アイコンを省き、項目名の操作範囲に字下げを含めます。7.5rem 未満なら開閉マークを項目名の次の行の末尾に置きます。リンクと開閉ボタンはそれぞれ独立したままです。フォルダーはマークを含めて引き続き一つのボタンです。折りたたんだ枝の中に現在のページがある場合は、枠の内側に線を描くので、矢印の位置は変わりません。
