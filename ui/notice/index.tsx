import type { Child } from "@takazudo/zfb/zudo-react";
import { Icon } from "../icons";
export type NoticeProps = {
  tone?: "default" | "busy" | "info" | "success" | "warning" | "error";
  children: Child;
  urgent?: boolean;
  id?: string;
};
export function Notice({
  tone = "default",
  urgent,
  id,
  children,
}: NoticeProps) {
  return (
    <div
      id={id}
      class="zui-notice"
      data-tone={tone}
      role={urgent ? "alert" : "status"}
      aria-atomic="true"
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
