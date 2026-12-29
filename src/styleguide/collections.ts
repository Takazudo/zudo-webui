import { defineCollection } from "@takazudo/zudo-sg/collections";
import { toSVG } from "@takazudo/zudo-icons/svg";
import { symbols, type IconName } from "../../ui/icons";

const labels: Record<IconName, string> = {
  copy: "コピー",
  busy: "処理中",
  retry: "再試行",
  info: "お知らせ",
  success: "完了",
  warning: "注意",
  error: "エラー",
  close: "閉じる",
  move: "移動",
  unread: "未読",
  delete: "削除",
  save: "保存",
};
export const collections = [
  defineCollection({
    slug: "zudo-icons",
    title: "zudo-icons · Rounded",
    description:
      "操作や状態を表す名前からアイコンを探せます。同じ図柄でも用途によって名前を使い分けます。",
    items: (Object.keys(symbols) as IconName[]).map((id) => {
      const component = ["close", "move"].includes(id)
        ? "dialog"
        : ["copy", "delete", "save"].includes(id)
          ? "button"
          : "notice";
      return {
        id,
        label: labels[id],
        description: id + " · " + symbols[id].id,
        keywords: [symbols[id].id],
        group: component === "notice" ? "状態と通知" : "操作",
        reference: {
          label: "使用例を見る",
          href: "/components/" + component + "/",
        },
      };
    }),
    snippets: [{ label: "用途名で指定", template: '<Icon name="{id}" />' }],
    render: ({ id }) => ({ html: toSVG(symbols[id]) }),
  }),
];
