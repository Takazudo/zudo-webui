import type { Child, HTMLAttributes } from "@takazudo/zfb/zudo-react";
import { Icon, type IconName } from "../icons";
type Content =
  | { children: Child; icon?: IconName; label?: string }
  | { icon: IconName; label: string; children?: never };
export type ButtonProps = Content &
  Partial<
    Pick<
      HTMLAttributes<HTMLButtonElement>,
      | "type"
      | "id"
      | "disabled"
      | "on:click"
      | "aria-pressed"
      | "aria-expanded"
      | "aria-controls"
      | "popovertarget"
      | "ref"
    >
  > & {
    tone?: "primary" | "secondary" | "destructive";
    busy?: boolean;
  };
export function Button({
  tone = "primary",
  children,
  icon,
  label,
  busy,
  disabled,
  ...props
}: ButtonProps) {
  const symbol = busy ? "busy" : icon;
  return (
    <button
      type="button"
      {...props}
      class="zui-button"
      data-tone={tone}
      aria-label={label}
      aria-busy={busy ? "true" : undefined}
      disabled={busy || disabled}
    >
      {symbol && <Icon name={symbol} />}
      {children}
    </button>
  );
}
