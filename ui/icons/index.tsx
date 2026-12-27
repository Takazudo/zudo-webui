import { toSVG } from "@takazudo/zudo-icons/svg";
import copy from "@takazudo/zudo-icons/styles/rounded/icons/copy";
import refresh from "@takazudo/zudo-icons/styles/rounded/icons/refresh";
import info from "@takazudo/zudo-icons/styles/rounded/icons/info";
import check from "@takazudo/zudo-icons/styles/rounded/icons/check";
import alert from "@takazudo/zudo-icons/styles/rounded/icons/alert";
import error from "@takazudo/zudo-icons/styles/rounded/icons/error";
import close from "@takazudo/zudo-icons/styles/rounded/icons/close";
import grip from "@takazudo/zudo-icons/styles/rounded/icons/grip";
import bell from "@takazudo/zudo-icons/styles/rounded/icons/bell";
import trash from "@takazudo/zudo-icons/styles/rounded/icons/trash";
import save from "@takazudo/zudo-icons/styles/rounded/icons/save";

export const symbols = {
  copy,
  busy: refresh,
  retry: refresh,
  info,
  success: check,
  warning: alert,
  error,
  close,
  move: grip,
  unread: bell,
  delete: trash,
  save,
};
export type IconName = keyof typeof symbols;
export function Icon({ name }: { name: IconName }) {
  return (
    <span
      class="zui-icon"
      data-symbol={name}
      aria-hidden="true"
      rawHtml={toSVG(symbols[name])}
    />
  );
}
