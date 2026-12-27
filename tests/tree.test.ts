import { test, expect, vi } from "vitest";
import { h, signal } from "@takazudo/zfb/zudo-react";
import {
  createIslandTest,
  renderClient,
} from "@takazudo/zfb/zudo-react/testing";
import { Tree, treeAncestors } from "../ui/tree";
import TreeExample from "../ui/tree/tree-example";

const nodes = [
  {
    id: "a:b",
    label: "親",
    href: "/parent/",
    children: [
      {
        id: "a b",
        label: "子",
        children: [{ id: "c", label: "末端", href: "/child/" }],
      },
    ],
  },
];

test("SSR exposes real links even under folded branches and hydrates the same controls", async () => {
  const view = createIslandTest(
    TreeExample,
    { id: "sample", label: "目次", nodes, initialId: "a:b" },
    { document },
  );
  try {
    const child = view.host.querySelector("a[href='/child/']")!;
    expect(child.closest("[hidden]")).toBeNull();
    const controls = Array.from(
      view.host.querySelectorAll("[aria-controls]"),
      (button) => button.getAttribute("aria-controls"),
    );
    expect(controls).toEqual([
      "zui-tree:sample:a%3Ab",
      "zui-tree:sample:a%20b",
    ]);
    const root = view.hydrate();
    await view.flush();
    expect(view.diagnostics).toEqual([]);
    expect(root).not.toBeNull();
    expect(child.isConnected).toBe(true);
    expect(child.closest("[hidden]")?.id).toBe(controls[1]);
    expect(view.host.querySelector("[aria-current=page]")?.textContent).toBe(
      "親",
    );
    expect(view.host.querySelector("button")?.disabled).toBe(false);
  } finally {
    view.dispose();
  }
});

test("a controlled update preserves mounted identities and restores focus to the closest visible disclosure", async () => {
  const expandedIds = signal(treeAncestors(nodes, "c"));
  const currentId = signal("c");
  const onExpandedChange = vi.fn();
  const onActivate = vi.fn();
  const view = renderClient(
    h(Tree, {
      id: "one",
      label: "目次",
      nodes,
      currentId,
      expandedIds,
      onExpandedChange,
      onActivate,
    }),
    { document },
  );
  try {
    await view.flush();
    const [parent, inner] = view.host.querySelectorAll("button");
    const child =
      view.host.querySelector<HTMLAnchorElement>("a[href='/child/']")!;
    child.focus();
    inner!.click();
    expect(onExpandedChange).toHaveBeenCalledWith(new Set(["a:b"]));
    expect(expandedIds.value).toEqual(new Set(["a:b", "a b"]));
    expect(onActivate).not.toHaveBeenCalled();
    expandedIds.value = new Set(["a:b"]);
    await view.flush();
    await vi.waitFor(() => expect(document.activeElement === inner).toBe(true));
    expandedIds.value = new Set();
    await view.flush();
    await vi.waitFor(() =>
      expect(document.activeElement === parent).toBe(true),
    );
    currentId.value = "a:b";
    expandedIds.value = treeAncestors(nodes, "c");
    await view.flush();
    expect(document.activeElement === parent).toBe(true);
    expect(child.isConnected).toBe(true);
    expect(child.closest("[hidden]")).toBeNull();
    expect(view.host.querySelector("[aria-current=page]")?.textContent).toBe(
      "親",
    );
    expect(view.diagnostics).toEqual([]);
  } finally {
    view.dispose();
  }
});

test("the example only handles ordinary activation of its own fragments", async () => {
  const view = renderClient(
    h(TreeExample, {
      id: "sample",
      label: "目次",
      nodes: [
        { id: "first", label: "最初", href: "#first" },
        { id: "other", label: "本文", href: "#heading" },
        { id: "exit", label: "外部", href: "https://example.org/" },
      ],
    }),
    { document },
  );
  const push = vi.spyOn(history, "pushState").mockImplementation(() => {});
  try {
    await view.flush();
    const links = view.host.querySelectorAll("a");
    function click(index: number, ctrlKey = false) {
      let handled: boolean | undefined;
      view.host.addEventListener(
        "click",
        (event) => {
          handled = event.defaultPrevented;
          event.preventDefault();
        },
        { once: true },
      );
      links[index]!.dispatchEvent(
        new MouseEvent("click", { bubbles: true, cancelable: true, ctrlKey }),
      );
      return handled;
    }
    expect(click(2)).toBe(false);
    expect(click(1)).toBe(false);
    expect(click(0, true)).toBe(false);
    expect(push).not.toHaveBeenCalled();
    expect(click(0)).toBe(true);
    expect(push).toHaveBeenCalledExactlyOnceWith(
      history.state,
      "",
      "#sample/first",
    );
  } finally {
    push.mockRestore();
    view.dispose();
  }
});
