type Box = Pick<DOMRect, "left" | "top" | "width" | "height">;
type Operation = "move" | "resize";
export function adjust(
  box: Box,
  action: Operation,
  dx: number,
  dy: number,
  viewport: { width: number; height: number },
  rem: number,
): Box {
  const { width: w, height: h } = viewport;
  const clamp = (n: number, min: number, max: number) =>
    Math.min(max, Math.max(n, min));
  const resize = action === "resize";
  const width = clamp(
    box.width + (resize ? dx : 0),
    resize ? 18 * rem : 0,
    resize ? w - box.left : w,
  );
  const height = clamp(
    box.height + (resize ? dy : 0),
    resize ? 12 * rem : 0,
    resize ? h - box.top : h,
  );
  return {
    width,
    height,
    left: clamp(box.left + (resize ? 0 : dx), 0, w - width),
    top: clamp(box.top + (resize ? 0 : dy), 0, h - height),
  };
}

export function bindGeometry(dialog: HTMLDialogElement, signal: AbortSignal) {
  const small = matchMedia("(max-width:37rem), (max-height:25rem)");
  const locked = () => small.matches || dialog.hasAttribute("data-maximized");
  const status = dialog.querySelector<HTMLElement>(":scope > [role=status]")!;
  const props = ["left", "top", "width", "height", "margin", "right", "bottom"];
  let drag:
    | { pointer: number; target: HTMLElement; x: number; y: number; box: Box }
    | undefined;
  function stop() {
    const active = drag;
    drag = undefined;
    if (active?.target.hasPointerCapture(active.pointer))
      active.target.releasePointerCapture(active.pointer);
  }
  function clearGeometry() {
    stop();
    for (const p of props) dialog.style.removeProperty(p);
  }
  function reset() {
    clearGeometry();
    status.textContent = "位置とサイズを初期化しました";
  }
  function apply(box: Box, action: Operation, x: number, y: number) {
    if (locked() || !dialog.open) return;
    const rect = adjust(
      box,
      action,
      x,
      y,
      { width: document.documentElement.clientWidth, height: innerHeight },
      parseFloat(getComputedStyle(document.documentElement).fontSize),
    );
    Object.assign(dialog.style, { margin: "0", right: "auto", bottom: "auto" });
    for (const [name, value] of Object.entries(rect))
      dialog.style.setProperty(name, value + "px");
    const { left, top, width, height } = dialog.getBoundingClientRect();
    status.textContent =
      "左 " +
      Math.round(left) +
      "、上 " +
      Math.round(top) +
      "、幅 " +
      Math.round(width) +
      "、高さ " +
      Math.round(height) +
      " ピクセル";
  }
  // Resize and media-query change can both fire for the same crossing.
  let wasLocked = locked();
  function fit() {
    const isLocked = locked();
    const enteringLock = isLocked && !wasLocked;
    wasLocked = isLocked;
    if (!dialog.open) return;
    stop();
    if (isLocked) {
      if (!enteringLock) return;
      const focused = document.activeElement;
      const ownsHandle =
        focused?.matches("[data-handle]") &&
        focused.closest("dialog") === dialog;
      if (ownsHandle)
        dialog
          .querySelector<HTMLButtonElement>(":scope > header > [data-close]")
          ?.focus({ preventScroll: true });
      if (ownsHandle || dialog.style.left) reset();
      return;
    }
    if (dialog.style.left) apply(dialog.getBoundingClientRect(), "move", 0, 0);
  }
  window.addEventListener("resize", fit, { signal });
  small.addEventListener("change", fit, { signal });
  dialog.addEventListener(
    "close",
    () => {
      clearGeometry();
      status.textContent = "";
    },
    { signal },
  );
  signal.addEventListener("abort", stop, { once: true });
  for (const action of ["move", "resize"] as const) {
    const target = dialog.querySelector<HTMLElement>(
      ':scope > * > [data-handle="' + action + '"]',
    );
    if (!target) continue;
    target.addEventListener(
      "pointerdown",
      (event) => {
        if (locked() || drag || event.button !== 0 || !event.isPrimary) return;
        target.setPointerCapture(event.pointerId);
        drag = {
          target,
          pointer: event.pointerId,
          x: event.clientX,
          y: event.clientY,
          box: dialog.getBoundingClientRect(),
        };
      },
      { signal },
    );
    target.addEventListener(
      "pointermove",
      (event) => {
        if (drag?.target === target && drag.pointer === event.pointerId)
          apply(
            drag.box,
            action,
            event.clientX - drag.x,
            event.clientY - drag.y,
          );
      },
      { signal },
    );
    for (const type of [
      "pointerup",
      "pointercancel",
      "lostpointercapture",
    ] as const)
      target.addEventListener(
        type,
        (event) => {
          if (drag?.target === target && drag.pointer === event.pointerId)
            stop();
        },
        { signal },
      );
    target.addEventListener("dblclick", reset, { signal });
    target.addEventListener(
      "keydown",
      (event) => {
        if (locked()) return;
        if (event.key === "Home") {
          event.preventDefault();
          reset();
          return;
        }
        const step = event.shiftKey ? 1 : 8;
        const dx =
          event.key === "ArrowLeft"
            ? -step
            : event.key === "ArrowRight"
              ? step
              : 0;
        const dy =
          event.key === "ArrowUp"
            ? -step
            : event.key === "ArrowDown"
              ? step
              : 0;
        if (dx || dy) {
          event.preventDefault();
          apply(dialog.getBoundingClientRect(), action, dx, dy);
        }
      },
      { signal },
    );
  }
}
