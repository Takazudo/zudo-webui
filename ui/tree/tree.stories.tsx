import type { Story, StoryMeta } from "@takazudo/zudo-sg/stories";
import TreeExample, { FolderExample, TreePair } from "./tree-example";

import folder from "@takazudo/zudo-icons/styles/rounded/icons/folder";
import file from "@takazudo/zudo-icons/styles/rounded/icons/file-text";
import book from "@takazudo/zudo-icons/styles/rounded/icons/book-open";
import home from "@takazudo/zudo-icons/styles/rounded/icons/home";
import grid from "@takazudo/zudo-icons/styles/rounded/icons/grid";
import message from "@takazudo/zudo-icons/styles/rounded/icons/message";
import layers from "@takazudo/zudo-icons/styles/rounded/icons/layers";
import shapes from "@takazudo/zudo-icons/styles/rounded/icons/shapes";
import user from "@takazudo/zudo-icons/styles/rounded/icons/user";
import info from "@takazudo/zudo-icons/styles/rounded/icons/info";
import type { TreeNode } from "../tree";

const meta: StoryMeta = {
  title: "Tree",
  category: "Navigation",
  description:
    "ページ名で選択し、右端のボタンで子の表示を切り替えます。移動先のないフォルダーは行全体で開閉できます。",
  usage:
    '<Tree id="pages" label="ページ" nodes={nodes} expandedIds={expanded} currentId={current} onExpandedChange={ids => { expanded.value = ids }} onActivate={node => { current.value = node.id }} />',
};
export default meta;

export const Pair: Story = {
  name: "コンパクトと標準",
  render: () => <TreePair />,
};
export const Folders: Story = {
  name: "フォルダー・ラベルのみ・空の枝",
  render: () => <FolderExample />,
};

const link = (
  id: string,
  label: string,
  icon: TreeNode["icon"] = file,
  children?: TreeNode[],
): TreeNode => ({ id, label, href: "#" + id, icon, children });

export const Documents: Story = {
  name: "ページをまとめる",
  render: () => (
    <TreeExample
      id="manual"
      label="ページ"
      density="compact"
      initialId="adsr"
      initiallyOpen={["intro", "practice"]}
      nodes={[
        {
          id: "intro",
          label: "はじめに",
          icon: folder,
          children: [link("start", "イントロダクション")],
        },
        {
          id: "basics",
          label: "音作りの基本",
          icon: folder,
          children: [
            link("osc", "オシレーター"),
            link("filter", "フィルター"),
            link("adsr", "ADSR と音の輪郭"),
            link("lfo", "LFO と変調"),
          ],
        },
        {
          id: "practice",
          label: "実践ガイド",
          icon: folder,
          children: [link("bass", "ベースを作る"), link("faq", "よくある質問")],
        },
      ]}
    />
  ),
};

export const Pages: Story = {
  name: "親ページと子ページ",
  render: () => (
    <TreeExample
      id="plan"
      label="ページ一覧"
      density="compact"
      initialId="products"
      initiallyOpen={["products", "journal", "support"]}
      nodes={[
        link("home", "トップページ", home, [
          link("products", "製品一覧", grid, [
            link("modules", "モジュール", layers),
            link("accessories", "アクセサリー", shapes),
          ]),
          link("journal", "読みもの", book, [
            link("notes", "制作ノート"),
            link("interviews", "インタビュー", user),
          ]),
          link("support", "サポート", message, [
            link("faq", "よくある質問", info),
            link("contact", "お問い合わせ", message),
          ]),
        ]),
      ]}
    />
  ),
};
