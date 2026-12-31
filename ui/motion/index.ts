import {
  isTransitionBeforePreparationEvent,
  isTransitionBeforeSwapEvent,
  type TransitionBeforePreparationEvent,
} from "@takazudo/zfb-runtime";

export function compatibleShell(current: Document, next: Document) {
  const shell = current.body.dataset.motionShell;
  if (
    !shell ||
    shell !== next.body.dataset.motionShell ||
    current.documentElement.lang !== next.documentElement.lang ||
    current.documentElement.dir !== next.documentElement.dir ||
    current.body.className !== next.body.className
  )
    return false;
  // The router marks executed scripts on the live document. Compare their actual sources too.
  function head(doc: Document) {
    const copy = doc.head.cloneNode(true) as HTMLElement;
    copy.querySelector("title")?.remove();
    copy
      .querySelectorAll("script")
      .forEach((s) => s.removeAttribute("data-zfb-exec"));
    return copy;
  }
  return (
    head(current).isEqualNode(head(next)) &&
    [current, next].every(
      (doc) =>
        doc.querySelectorAll("body > main").length === 1 &&
        !doc.querySelector(
          "main [data-zfb-island],main [data-zfb-island-skip-ssr],main script",
        ),
    )
  );
}

export interface MotionOptions {
  indicator: HTMLElement;
  prepare?: (event: TransitionBeforePreparationEvent) => void;
  afterSwap?: () => void;
}
let disposePrevious: (() => void) | undefined;

/** Install inside a persistent island. ClientRouter owns navigation and history. */
export function installMotion({
  indicator,
  prepare,
  afterSwap,
}: MotionOptions) {
  disposePrevious?.();
  const lifetime = new AbortController();
  const { signal } = lifetime;
  let pending: TransitionBeforePreparationEvent | undefined;
  let committed: AbortSignal | undefined;
  let timer = 0;
  function stopLoading() {
    clearTimeout(timer);
    if (!indicator.hidden) indicator.hidden = true;
  }
  function finish() {
    stopLoading();
    pending = undefined;
  }
  document.addEventListener(
    "zfb:before-preparation",
    (event) => {
      if (!isTransitionBeforePreparationEvent(event) || event.signal.aborted)
        return;
      finish();
      pending = event;
      timer = window.setTimeout(() => {
        if (pending === event) indicator.hidden = false;
      }, 120);
      event.signal.addEventListener(
        "abort",
        () => {
          // zfb may emit popstate while settling a committed fragment.
          // Its signal aborts synchronously before the matching after-swap.
          if (pending === event && committed !== event.signal) finish();
        },
        { once: true },
      );
      try {
        prepare?.(event);
      } catch (error) {
        if (pending === event) finish();
        throw error;
      }
      const load = event.loader;
      event.loader = async () => {
        try {
          await load();
          // The document is ready. A slow native transition must not trigger
          // loading UI. Keep request ownership through the swap for focus.
          if (pending === event) stopLoading();
        } catch (error) {
          if (pending === event) finish();
          throw error;
        }
      };
    },
    { signal },
  );
  document.addEventListener(
    "zfb:before-swap",
    (event) => {
      if (
        !isTransitionBeforeSwapEvent(event) ||
        pending?.signal !== event.signal
      )
        return;
      const full = event.swap;
      const narrow = compatibleShell(document, event.newDocument);
      if (narrow) event.viewTransition.skipTransition();
      event.swap = () => {
        committed = event.signal;
        if (!narrow) {
          full();
          return;
        }
        const next = event.newDocument.querySelector("body > main")!;
        next.classList.add("zui-arrive");
        document.title = event.newDocument.title;
        document.querySelector("body > main")!.replaceWith(next);
      };
    },
    { signal },
  );
  document.addEventListener(
    "zfb:after-swap",
    () => {
      if (!committed || committed !== pending?.signal) return;
      committed = undefined;
      finish();
      afterSwap?.();
      if (document.querySelector("dialog:modal")) return;
      let fragment = location.hash.slice(1);
      try {
        fragment = decodeURIComponent(fragment);
      } catch {
        /* malformed fragment, use main */
      }
      const target =
        document.getElementById(fragment) ?? document.querySelector("main");
      if (target) {
        if (target.tabIndex < 0 && !target.hasAttribute("tabindex"))
          target.tabIndex = -1;
        target.focus({ preventScroll: true });
      }
    },
    { signal },
  );
  // zfb 10.2 emits untagged aborts, including late events from previous loaders.
  document.addEventListener(
    "zfb:navigation-aborted",
    () => {
      if (
        pending?.signal.aborted ||
        pending?.defaultPrevented ||
        pending?.signal === committed
      )
        finish();
    },
    { signal },
  );
  window.addEventListener("pagehide", finish, { signal });
  function dispose() {
    lifetime.abort();
    finish();
    if (disposePrevious === dispose) disposePrevious = undefined;
  }
  disposePrevious = dispose;
  return dispose;
}
