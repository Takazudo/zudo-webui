"use client";
import { computed, getScope, signal } from "@takazudo/zfb/zudo-react";
import book from "@takazudo/zudo-icons/styles/rounded/icons/book-open";
import folder from "@takazudo/zudo-icons/styles/rounded/icons/folder";
import file from "@takazudo/zudo-icons/styles/rounded/icons/file-text";
import { Tree, treeAncestors, type TreeNode } from "../tree";

const page = (id: string, label: string, children?: TreeNode[]): TreeNode => ({
  id,
  label,
  href: "#" + id,
  icon: children ? folder : file,
  children,
});

const chapters: TreeNode[] = [
  {
    ...page("synth", "シンセ入門", [
      page("basics", "音作りの基本", [
        page("osc", "オシレーター"),
        page("adsr", "ADSR と音の輪郭"),
      ]),
      page("practice", "実践ガイド", [
        page("bass", "ベースを作る"),
        page("faq", "よくある質問"),
      ]),
      page("terms", "用語集"),
    ]),
    icon: book,
  },
];

const folders: TreeNode[] = [
  {
    id: "docs",
    label: "はじめに",
    icon: folder,
    children: [
      { id: "intro", label: "概要" },
      { id: "empty", label: "準備中", children: [], icon: folder },
      {
        id: "examples",
        label: "波形とフィルターを組み合わせて音の輪郭を整える方法",
        icon: folder,
        children: [
          page("waves", "オシレーターの波形を選んで音の違いを確かめる"),
          page("envelope", "AmplitudeEnvelopeAttackDecaySustainRelease"),
        ],
      },
    ],
  },
];

export interface ExampleProps {
  id: string;
  label: string;
  nodes?: readonly TreeNode[];
  initialId?: string;
  density?: "compact" | "standard";
  initiallyOpen?: readonly string[];
}

/** A serializable Island boundary. The parent owns selection and expansion. */
export default function TreeExample({
  id,
  label,
  nodes = chapters,
  initialId = "adsr",
  density = "standard",
  initiallyOpen = [],
}: ExampleProps) {
  const current = signal<string | null>(initialId);
  const expanded = signal(
    new Set([...initiallyOpen, ...treeAncestors(nodes, initialId)]),
  );
  const query = signal("");
  const index = new Map<string, TreeNode>();
  function register(node: TreeNode): TreeNode {
    const item = {
      ...node,
      href:
        node.href === "#" + node.id
          ? "#" + encodeURIComponent(id) + "/" + encodeURIComponent(node.id)
          : node.href,
      children: node.children?.map(register),
    };
    index.set(node.id, item);
    return item;
  }
  const items = nodes.map(register);
  const ready = signal(false);
  getScope().onActivate(() => {
    ready.value = true;
    // A fragment belongs to one example, even when both show the same nodes.
    function reveal() {
      const match = Array.from(index.values()).find(
        (node) => node.href === location.hash,
      );
      if (!match || query.value.trim()) return;
      current.value = match.id;
      expanded.value = new Set([
        ...expanded.value,
        ...treeAncestors(nodes, match.id),
      ]);
    }
    reveal();
    window.addEventListener("hashchange", reveal);
    return () => window.removeEventListener("hashchange", reveal);
  });
  return (
    <section class="zui-tree-example" data-density={density}>
      <label hidden={computed(() => !ready.value)}>
        {label}を検索
        <input
          type="search"
          on:input={(event) => {
            query.value = event.currentTarget.value;
          }}
        />
      </label>
      <Tree
        id={id}
        label={label}
        nodes={items}
        currentId={current}
        expandedIds={expanded}
        onExpandedChange={(ids) => {
          expanded.value = ids;
        }}
        onActivate={(node) => {
          current.value = node.id;
        }}
        query={query}
      />
      <output>
        選択中　
        {computed(() => index.get(current.value ?? "")?.label ?? "なし")}
      </output>
    </section>
  );
}

export function TreePair() {
  return (
    <div class="zui-tree-pair">
      <TreeExample id="guide" label="入門編" density="compact" />
      <TreeExample id="guide-standard" label="入門編（標準）" />
    </div>
  );
}

export function FolderExample() {
  return (
    <TreeExample
      id="documents"
      label="ページ"
      nodes={folders}
      initialId="envelope"
    />
  );
}
