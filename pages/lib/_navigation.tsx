"use client";
import { signal, getScope, computed } from "@takazudo/zfb/zudo-react";
import book from "@takazudo/zudo-icons/styles/rounded/icons/book-open";
import grid from "@takazudo/zudo-icons/styles/rounded/icons/grid";
import palette from "@takazudo/zudo-icons/styles/rounded/icons/palette";
import layers from "@takazudo/zudo-icons/styles/rounded/icons/layers";
import { Tree, type TreeNode } from "../../ui/tree";
import { chapters } from "../../src/styleguide/inputs.mjs";
import { products } from "../../src/examples/fixtures";

const nodes: TreeNode[] = [
  {
    id: "guide",
    label: "使い方",
    href: "/docs/getting-started/",
    icon: book,
    children: chapters,
  },
  {
    id: "components",
    label: "コンポーネント",
    href: "/components/",
    icon: grid,
    children: [
      ...[
        "Button",
        "Density",
        "Dialog",
        "Icons",
        "Motion",
        "Notice",
        "Tree",
      ].map((label) => ({
        id: label,
        label,
        href: "/components/" + label.toLowerCase() + "/",
      })),
      {
        id: "rounded",
        label: "アイコン一覧 · Rounded",
        href: "/collections/zudo-icons/",
      },
    ],
  },
  { id: "tokens", label: "デザイントークン", href: "/tokens/", icon: palette },
  {
    id: "examples",
    label: "プロダクトの作例",
    href: "/examples/",
    icon: layers,
    children: Object.entries(products).map(([id, [label]]) => ({
      id,
      label,
      href: "/examples/" + id + "/",
    })),
  },
  { id: "recipe", label: "ページ遷移のレシピ", href: "/recipes/" },
];

export default function SiteNavigation() {
  const current = signal<string | null>(null);
  const query = signal("");
  const open = signal(new Set(["examples"]));
  const ready = signal(false);
  getScope().onActivate(() => {
    ready.value = true;
  });
  return (
    <section class="zui-index" data-density="standard">
      <label hidden={computed(() => !ready.value)}>
        目次を検索
        <input
          type="search"
          on:input={(e) => {
            query.value = e.currentTarget.value;
          }}
        />
      </label>
      <Tree
        id="site"
        label="リファレンス"
        nodes={nodes}
        currentId={current}
        expandedIds={open}
        query={query}
        onExpandedChange={(next) => {
          open.value = next;
        }}
        onActivate={() => {
          /* Native links also work before hydration. */
        }}
      />
    </section>
  );
}
