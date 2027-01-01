import {
  For,
  getScope,
  signal,
  computed,
  type Child,
} from "@takazudo/zfb/zudo-react";
import { Tree, treeAncestors, type TreeNode } from "../../ui/tree";
import { Button } from "../../ui/button";

export interface Slots {
  actions: Child;
  feedback?: Child;
  list: Child;
  work: Child;
  right?: { label: string; content: Child };
  dialog?: Child;
}
// Tree snapshots its nodes on mount and owns any folds made with its query
// prop. Project the results here so both panes use the controlled expansion API.
// A branch match keeps its subtree. A leaf match keeps its ancestors.
function filterPages(
  nodes: readonly TreeNode[],
  term: string,
): readonly TreeNode[] {
  if (!term) return nodes;
  return nodes.flatMap((node) => {
    if (node.label.toLowerCase().includes(term)) return [node];
    const children = filterPages(node.children ?? [], term);
    return children.length ? [{ ...node, children }] : [];
  });
}

export function selection(initial: string, opened: string[]) {
  const current = signal(initial);
  const expanded = signal(new Set(opened));
  const query = signal("");
  const term = computed(() => query.value.trim().toLowerCase());
  const searches = computed(() => [term.value]);
  const filteredExpansion = signal(new Set(opened));
  getScope().effect(() => {
    void query.value;
    filteredExpansion.value = new Set(opened);
  });
  const expansion = () => (term.value ? filteredExpansion : expanded);
  function select(id: string, nodes: TreeNode[]) {
    current.value = id;
    const active = expansion();
    active.value = new Set([...active.value, ...treeAncestors(nodes, id)]);
  }
  function list(id: string, nodes: TreeNode[]) {
    return (
      <>
        <label>
          ページを検索
          <input type="search" modelValue={query} />
        </label>
        <For each={searches} by={(key) => key}>
          {(key) => (
            <Tree
              id={id}
              label="ページツリー"
              nodes={filterPages(nodes, key.value)}
              currentId={current}
              expandedIds={key.value ? filteredExpansion : expanded}
              onExpandedChange={(next) => (expansion().value = next)}
              onActivate={(node, event) => {
                event.preventDefault();
                select(node.id, nodes);
              }}
            />
          )}
        </For>
      </>
    );
  }
  return { current, select, list };
}

export function zoomControl(minimum = signal(50)) {
  const zoom = signal(100);
  const buttons = () => (
    <div class="ex-actions">
      <Button
        tone="secondary"
        label="縮小"
        disabled={computed(() => zoom.value <= minimum.value)}
        on:click={() => (zoom.value -= 25)}
      >
        −
      </Button>
      <Button
        tone="secondary"
        label="倍率を戻す"
        on:click={() => (zoom.value = 100)}
      >
        {computed(() => zoom.value + "%")}
      </Button>
      <Button
        tone="secondary"
        label="拡大"
        disabled={computed(() => zoom.value >= 200)}
        on:click={() => (zoom.value += 25)}
      >
        ＋
      </Button>
    </div>
  );
  return { zoom, buttons };
}
