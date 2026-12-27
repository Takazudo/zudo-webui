"use client";

import {
  computed,
  getScope,
  signal,
  type ReadonlySignal,
  type Ref,
} from "@takazudo/zfb/zudo-react";
import type { Leaf } from "@takazudo/zudo-icons/validate";
import { toSVG } from "@takazudo/zudo-icons/svg";
import right from "@takazudo/zudo-icons/styles/rounded/icons/chevron-right";
import down from "@takazudo/zudo-icons/styles/rounded/icons/chevron-down";

export interface TreeNode {
  readonly id: string;
  readonly label: string;
  readonly href?: string;
  readonly icon?: Leaf<"rounded">;
  readonly children?: readonly TreeNode[];
}

export interface TreeProps {
  /** Unique, stable instance name, including during SSR. */
  id: string;
  label: string;
  nodes: readonly TreeNode[];
  currentId: ReadonlySignal<string | null>;
  expandedIds: ReadonlySignal<ReadonlySet<string>>;
  onExpandedChange: (ids: Set<string>) => void;
  onActivate: (node: TreeNode, event: MouseEvent) => void;
  query?: ReadonlySignal<string>;
}

/** Include the complete path to an incoming deep link. */
export function treeAncestors(nodes: readonly TreeNode[], id: string | null) {
  const path = new Set<string>();
  function visit(node: TreeNode): boolean {
    if (node.id === id) return true;
    if (!node.children?.some(visit)) return false;
    path.add(node.id);
    return true;
  }
  if (id !== null) nodes.some(visit);
  return path;
}

// A matching branch keeps its contents. A matching descendant keeps its path.
function matches(nodes: readonly TreeNode[], term: string) {
  const result = new Set<string>();
  function visit(node: TreeNode, parentMatches: boolean) {
    const found = parentMatches || node.label.toLowerCase().includes(term);
    node.children?.forEach((child) => visit(child, found));
    if (found || node.children?.some((child) => result.has(child.id)))
      result.add(node.id);
  }
  nodes.forEach((node) => visit(node, false));
  return result;
}

const rowSelector = ".zui-tree-row";
const visibleRows = (root: Element) =>
  Array.from(root.querySelectorAll<HTMLElement>(rowSelector)).filter(
    (row) => !row.closest("[hidden]"),
  );
const parentRow = (row: Element) => row.closest("ul")?.previousElementSibling;
const disclosure = (row: Element) =>
  row.querySelector<HTMLButtonElement>("[aria-expanded]");

function navigate(event: KeyboardEvent) {
  if (
    event.defaultPrevented ||
    event.metaKey ||
    event.altKey ||
    event.ctrlKey ||
    event.shiftKey ||
    event.isComposing
  )
    return;
  const control = event.target;
  if (!(control instanceof HTMLElement) || !control.matches("a,button")) return;
  const row = control.closest<HTMLElement>(rowSelector);
  if (!row || !(event.currentTarget instanceof HTMLElement)) return;
  const rows = visibleRows(event.currentTarget);
  const index = rows.indexOf(row);
  const toggle = disclosure(row);
  const expanded = toggle?.getAttribute("aria-expanded") === "true";
  let next: Element | null | undefined;
  switch (event.key) {
    case "ArrowDown":
      next = rows[index + 1];
      break;
    case "ArrowUp":
      next = rows[index - 1];
      break;
    case "Home":
      next = rows[0];
      break;
    case "End":
      next = rows.at(-1);
      break;
    case "ArrowRight":
      if (expanded) next = rows[index + 1];
      else toggle?.click();
      break;
    case "ArrowLeft":
      if (expanded) toggle?.click();
      else next = parentRow(row);
      break;
    default:
      return;
  }
  event.preventDefault();
  next?.querySelector<HTMLElement>("a,button")?.focus();
}

// Controlled updates can fold several levels at once. Return focus to the
// nearest visible ancestor before layout drops focus from the hidden control.
function watchFocus(root: HTMLElement) {
  const observer = new MutationObserver(() => {
    const active = root.ownerDocument.activeElement;
    if (!active || !root.contains(active) || !active.closest("[hidden]"))
      return;
    let row: Element | null | undefined = active.closest(rowSelector);
    while (row?.closest("[hidden]")) row = parentRow(row);
    const target = row && disclosure(row);
    (
      target ||
      visibleRows(root)[0]?.querySelector<HTMLElement>("a,button") ||
      root
    ).focus();
  });
  observer.observe(root, { subtree: true, attributeFilter: ["hidden"] });
  return () => observer.disconnect();
}

export function Tree(props: TreeProps) {
  const { id, label, nodes, currentId, expandedIds, query } = props;
  const root: Ref<HTMLElement> = { current: null };
  const scope = getScope();
  // Without JS every destination remains available, including folded pages.
  const ready = signal(false);
  scope.onActivate(() => {
    ready.value = true;
    return watchFocus(root.current!);
  });
  const term = computed(() => query?.value.trim().toLowerCase() ?? "");
  const results = computed(() =>
    term.value ? matches(nodes, term.value) : null,
  );
  const folded = signal(new Set<string>());
  scope.effect(() => {
    // Start every new search with all matching paths open.
    if (query) {
      void query.value;
      folded.value = new Set();
    }
  });
  const ancestors = computed(() => treeAncestors(nodes, currentId.value));
  const prefix = encodeURIComponent(id);

  function item(node: TreeNode, depth: number) {
    const children = node.children ?? [];
    const branch = children.length > 0;
    const folder = branch && node.href === undefined;
    const group = `zui-tree:${prefix}:${encodeURIComponent(node.id)}`;
    const open = computed(
      () =>
        !ready.value ||
        (results.value
          ? !folded.value.has(node.id)
          : expandedIds.value.has(node.id)),
    );
    const current = computed(() =>
      currentId.value === node.id ? "page" : null,
    );
    const contains = computed(
      () => !open.value && ancestors.value.has(node.id),
    );
    const action = computed(
      () =>
        `「${node.label}」を${open.value ? "折りたたむ" : "展開"}${contains.value ? "（現在のページを含む）" : ""}`,
    );
    function toggle() {
      const searching = results.value !== null;
      const next = new Set(searching ? folded.value : expandedIds.value);
      if (next.has(node.id)) next.delete(node.id);
      else next.add(node.id);
      if (searching) folded.value = next;
      else props.onExpandedChange(next);
    }
    const activate = (event: MouseEvent) => {
      if (
        !event.defaultPrevented &&
        !event.metaKey &&
        !event.ctrlKey &&
        !event.shiftKey &&
        !event.altKey &&
        event.button === 0
      )
        props.onActivate(node, event);
    };
    const caption = (
      <>
        {node.icon && (
          <span
            class="zui-tree-icon"
            aria-hidden="true"
            rawHtml={toSVG(node.icon)}
          />
        )}
        <span class="zui-tree-text">{node.label}</span>
      </>
    );
    const disabled = computed(() => !ready.value);
    return (
      <li
        style={{ "--tree-depth": String(depth) }}
        hidden={computed(
          () => results.value !== null && !results.value.has(node.id),
        )}
      >
        <div class="zui-tree-row">
          {node.href !== undefined ? (
            <a
              id={prefix + "/" + encodeURIComponent(node.id)}
              href={node.href}
              aria-current={current}
              on:click={activate}
            >
              {caption}
            </a>
          ) : (
            !branch && (
              <button
                type="button"
                disabled={disabled}
                aria-current={current}
                on:click={activate}
              >
                {caption}
              </button>
            )
          )}
          {branch && (
            <button
              type="button"
              disabled={disabled}
              class={folder ? "zui-tree-folder" : "zui-tree-toggle"}
              aria-controls={group}
              aria-expanded={computed(() => String(open.value))}
              aria-label={action}
              title={action}
              data-contains-current={computed(() =>
                contains.value ? "" : null,
              )}
              on:click={toggle}
            >
              {folder && caption}
              <span
                class="zui-tree-mark"
                aria-hidden="true"
                rawHtml={computed(() => toSVG(open.value ? down : right))}
              />
            </button>
          )}
        </div>
        {branch && (
          <ul id={group} hidden={computed(() => !open.value)}>
            {children.map((child) => item(child, depth + 1))}
          </ul>
        )}
      </li>
    );
  }
  return (
    <nav
      class="zui-tree"
      aria-label={label}
      ref={root}
      tabindex={-1}
      on:keydown={navigate}
    >
      <ul>{nodes.map((node) => item(node, 0))}</ul>
      <p
        role="status"
        hidden={computed(() => (results.value?.size ?? nodes.length) > 0)}
      >
        表示するページがありません。
      </p>
    </nav>
  );
}
