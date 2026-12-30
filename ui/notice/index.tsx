import type { Child } from "@takazudo/zfb/zudo-react";
import { Icon } from "../icons";
export type NoticeProps = {
  tone?: "default" | "busy" | "info" | "success" | "warning" | "error";
  /** Use field validation colors for an input error. */
  "data-zui-notice-kind"?: "input-error";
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
      data-zui-notice-kind={kind === "input-error" ? kind : undefined}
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
