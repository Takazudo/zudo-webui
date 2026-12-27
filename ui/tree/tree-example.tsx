"use client";
import { computed, getScope, signal, type Ref } from "@takazudo/zfb/zudo-react";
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

// The catalog scrolls outside its same-origin preview. Native focus scrolling
// can leave a control underneath a sticky toolbar, especially after reflow.
function watchExampleFocus(example: HTMLElement) {
  const frame = window.frameElement;
  const host = frame?.ownerDocument.defaultView ?? window;
  let pending = 0;
  function check() {
    pending = 0;
    const control = example.querySelector(":focus-visible");
    if (!control || !document.hasFocus()) return;
    const rect = control.getBoundingClientRect();
    // The header and preview toolbar can both wrap. Test the actual
    // exposed edges instead of assuming a fixed amount of clearance.
    const box = frame?.getBoundingClientRect();
    const x =
      rect.left + rect.width / 2 + (box?.left ?? 0) + (frame?.clientLeft ?? 0);
    const top = rect.top + (box?.top ?? 0) + (frame?.clientTop ?? 0);
    const target = frame ?? control;
    const exposed = (y: number) =>
      target.contains(host.document.elementFromPoint(x, y));
    const bottom = top + rect.height;
    if (
      top < 0 ||
      bottom > host.innerHeight ||
      !exposed(top + 1) ||
      !exposed(bottom - 1)
    )
      control.scrollIntoView({
        block: "center",
        inline: "nearest",
        behavior: "instant",
      });
  }
  function schedule() {
    if (!pending) pending = requestAnimationFrame(check);
  }
  const observer = new ResizeObserver(schedule);
  observer.observe(example);
  example.addEventListener("focusin", schedule);
  host.addEventListener("resize", schedule);
  return () => {
    cancelAnimationFrame(pending);
    observer.disconnect();
    example.removeEventListener("focusin", schedule);
    host.removeEventListener("resize", schedule);
  };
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
  const section: Ref<HTMLElement> = { current: null };
  const fragment = (node: TreeNode) =>
    "#" + encodeURIComponent(id) + "/" + encodeURIComponent(node.id);
  const current = signal<string | null>(initialId);
  const expanded = signal(
    new Set([...initiallyOpen, ...treeAncestors(nodes, initialId)]),
  );
  const query = signal("");
  const index = new Map<string, TreeNode>();
  function register(node: TreeNode): TreeNode {
    const item = {
      ...node,
      href: node.href === "#" + node.id ? fragment(node) : node.href,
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
    const stop = watchExampleFocus(section.current!);
    return () => {
      stop();
      window.removeEventListener("hashchange", reveal);
    };
  });
  return (
    <section ref={section} class="zui-tree-example" data-density={density}>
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
        onActivate={(node, event) => {
          current.value = node.id;
          // Only the example's own links select in place. Native fragment
          // navigation would align the link with the top of the outer page.
          if (node.href === fragment(node)) {
            event.preventDefault();
            if (location.hash !== node.href)
              history.pushState(history.state, "", node.href);
          }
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
