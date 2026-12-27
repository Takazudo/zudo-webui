import { getScope, type Ref, type Child } from "@takazudo/zfb/zudo-react";
import { Icon } from "../icons";
import { bindGeometry } from "./geometry";

export type DialogProps = {
  id: string;
  title: string;
  children: Child;
  movable?: boolean;
  resizable?: boolean;
  maximized?: boolean;
  onDismiss?: () => void;
};
/** Native showModal() supplies the focus scope and inert background. Use show() for tools. */
export function openDialog(id: string, modal = true) {
  const dialog = document.getElementById(id);
  if (!(dialog instanceof HTMLDialogElement) || dialog.open) return;
  const opener = document.activeElement;
  if (modal) dialog.showModal();
  else dialog.show();
  dialog
    .querySelector<HTMLButtonElement>(":scope > header > [data-close]")
    ?.focus({ preventScroll: true });
  dialog.addEventListener(
    "close",
    () => {
      if (
        opener instanceof HTMLElement &&
        opener.isConnected &&
        !dialog.open &&
        (document.activeElement === document.body ||
          dialog.contains(document.activeElement))
      )
        opener.focus({ preventScroll: true });
    },
    { once: true },
  );
}
export function Dialog({
  id,
  title,
  children,
  movable,
  resizable,
  maximized,
  onDismiss,
}: DialogProps) {
  const ref: Ref<HTMLDialogElement> = { current: null };
  function dismiss() {
    if (onDismiss) onDismiss();
    else ref.current?.close();
  }
  getScope().onActivate(() => {
    const dialog = ref.current!;
    const lifetime = new AbortController();
    const { signal } = lifetime;
    bindGeometry(dialog, signal);
    dialog.addEventListener(
      "cancel",
      (event) => {
        if (event.defaultPrevented) return;
        event.preventDefault();
        dismiss();
      },
      { signal },
    );
    dialog.addEventListener(
      "keydown",
      (event) => {
        if (
          event.key === "Escape" &&
          !event.defaultPrevented &&
          !dialog.matches(":modal") &&
          !dialog.querySelector(":popover-open") &&
          event.target instanceof Element &&
          event.target.closest("dialog") === dialog
        ) {
          event.preventDefault();
          dismiss();
        }
      },
      { signal },
    );
    return () => lifetime.abort();
  });
  return (
    <dialog
      id={id}
      ref={ref}
      class="zui-dialog"
      aria-labelledby={id + "-title"}
      data-maximized={maximized ? "true" : undefined}
    >
      <header>
        {movable && !maximized && (
          <button
            type="button"
            data-handle="move"
            aria-label="ダイアログを移動"
            aria-describedby={id + "-keys"}
          >
            <Icon name="move" />
          </button>
        )}
        <h2 id={id + "-title"}>{title}</h2>
        <button
          type="button"
          data-close=""
          aria-label="閉じる"
          on:click={dismiss}
        >
          <Icon name="close" />
        </button>
      </header>
      <div class="zui-dialog-body">{children}</div>
      {resizable && !maximized && (
        <footer>
          <button
            type="button"
            data-handle="resize"
            aria-label="ダイアログのサイズを変更"
            aria-describedby={id + "-keys"}
          >
            <svg viewBox="0 0 20 20" aria-hidden="true">
              <path
                d="M3 17L17 3M9 17L17 9M15 17L17 15"
                stroke="currentColor"
                stroke-width="1.65"
                stroke-linecap="round"
                fill="none"
              />
            </svg>
          </button>
        </footer>
      )}
      <span class="zui-sr" id={id + "-keys"}>
        矢印キーで8ピクセル、Shiftと矢印キーで1ピクセル調整。Homeまたはダブルクリックで初期化。
      </span>
      <span class="zui-sr" role="status" aria-atomic="true" />
    </dialog>
  );
}
