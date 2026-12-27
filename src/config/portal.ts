// For containers mounted outside the opener's DOM subtree, including a
// same-origin frame's documentElement. Native showModal() stays in its subtree.
export function bindPortalScope(opener: Element, target: HTMLElement) {
  const attributes = ["data-theme", "data-density"];
  const previous = attributes.map((name) => target.getAttribute(name));
  function set(name: string, value: string | null) {
    if (value === null) target.removeAttribute(name);
    else target.setAttribute(name, value);
  }
  function sync() {
    for (const name of attributes) {
      set(name, opener.closest("[" + name + "]")?.getAttribute(name) ?? null);
    }
  }
  sync();
  const observer = new MutationObserver(sync);
  for (let node: Element | null = opener; node; node = node.parentElement) {
    observer.observe(node, { attributeFilter: attributes });
  }
  return () => {
    observer.disconnect();
    attributes.forEach((name, i) => set(name, previous[i]));
  };
}
