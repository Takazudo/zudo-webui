import type { Child } from "@takazudo/zfb/zudo-react";
import { Icon } from "../icons";
type NoticeTone =
  | {
      tone?: "default" | "busy" | "info" | "success" | "warning";
      "data-zui-notice-kind"?: never;
    }
  | {
      tone: "error";
      /** Use field validation colors instead of the general failure colors. */
      "data-zui-notice-kind"?: "input-error";
    };
export type NoticeProps = NoticeTone & {
  children: Child;
  urgent?: boolean;
  /** Disable only when another live region already announces this message. */
  announce?: boolean;
  id?: string;
};
export function Notice({
  tone = "default",
  "data-zui-notice-kind": kind,
  urgent,
  announce = true,
  id,
  children,
}: NoticeProps) {
  return (
    <div
      id={id}
      class="zui-notice"
      data-tone={tone}
      data-zui-notice-kind={
        tone === "error" && kind === "input-error" ? kind : undefined
      }
      role={announce ? (urgent ? "alert" : "status") : undefined}
      aria-atomic={announce ? "true" : undefined}
    >
      <Icon name={tone === "default" ? "copy" : tone} />
      <div>{children}</div>
    </div>
  );
}
export function UnreadCount({ count }: { count: number }) {
  return count > 0 ? (
    <span class="zui-unread">
      <span class="zui-sr">未読</span>
      {count}
      <span class="zui-sr">件</span>
    </span>
  ) : null;
}
