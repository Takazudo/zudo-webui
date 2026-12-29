import { signal, computed, type Child } from "@takazudo/zfb/zudo-react";
import { Tree, treeAncestors, type TreeNode } from "../../ui/tree";
import { Button } from "../../ui/button";

export interface Slots {
  actions: Child;
  list: Child;
  work: Child;
  right?: { label: string; content: Child };
  dialog?: Child;
}
export function selection(initial: string, opened: string[]) {
  const current = signal(initial);
  const expanded = signal(new Set(opened));
  const query = signal("");
  function select(id: string, nodes: TreeNode[]) {
    current.value = id;
    expanded.value = new Set([...expanded.value, ...treeAncestors(nodes, id)]);
  }
  function list(id: string, nodes: TreeNode[]) {
    return (
      <>
        <label>
          ページを検索
          <input type="search" modelValue={query} />
        </label>
        <Tree
          id={id}
          label="ページツリー"
          nodes={nodes}
          currentId={current}
          expandedIds={expanded}
          query={query}
          onExpandedChange={(next) => (expanded.value = next)}
          onActivate={(node, event) => {
            event.preventDefault();
            select(node.id, nodes);
          }}
        />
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
