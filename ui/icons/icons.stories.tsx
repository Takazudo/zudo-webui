import type { Story, StoryMeta } from "@takazudo/zudo-sg/stories";
import { Icon, symbols, type IconName } from "./index";
export default {
  title: "Icons",
  category: "基本",
  description:
    "役割ごとに選んだ Rounded のアイコンです。操作の名前はボタンや隣の文言で伝えます。",
  usage: '<Icon name="save"/> 保存',
} satisfies StoryMeta;
const labels: Record<IconName, string> = {
  save: "保存",
  copy: "コピー",
  move: "移動",
  close: "閉じる",
  busy: "処理中",
  retry: "再試行",
  info: "案内",
  success: "成功",
  warning: "警告",
  error: "エラー",
  unread: "未読",
  delete: "削除",
};
export const Collection: Story = {
  name: "役割とアイコン",
  render: () => (
    <dl class="zui-feedback">
      {(Object.keys(symbols) as IconName[]).map((name) => (
        <div key={name} class="zui-buttons">
          <dt>
            <Icon name={name} /> {labels[name]}
          </dt>
          <dd>
            {name} → {symbols[name].id}
          </dd>
        </div>
      ))}
    </dl>
  ),
};
