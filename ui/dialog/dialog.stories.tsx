import type { Story, StoryMeta } from "@takazudo/zudo-sg/stories";
import { signal } from "@takazudo/zfb/zudo-react";
import { Dialog, openDialog, type DialogProps } from "./index";
import { Button } from "../button";
export default {
  usage: '<Dialog id="help" title="使い方" movable>説明</Dialog>',
  title: "Dialog",
  category: "操作",
  description:
    "固定の確認、非モーダルの道具、移動とサイズ変更ができる参照画面です。",
} satisfies StoryMeta;
function Confirmation() {
  const message = signal("");
  function finish(text: string) {
    (document.getElementById("confirm-delete") as HTMLDialogElement).close();
    message.value = text;
  }
  return (
    <div class="zui-feedback">
      <Button tone="secondary" on:click={() => openDialog("confirm-delete")}>
        削除の確認
      </Button>
      <output>{message}</output>
      <Dialog id="confirm-delete" title="下書きを削除しますか？">
        <div class="zui-feedback">
          <p>「音の立ち上がり」を削除します。元に戻せません。</p>
          <div class="zui-buttons">
            <Button
              tone="secondary"
              on:click={() => finish("削除をやめました")}
            >
              キャンセル
            </Button>
            <Button
              tone="destructive"
              on:click={() => finish("下書きを削除しました")}
            >
              削除
            </Button>
          </div>
        </div>
      </Dialog>
    </div>
  );
}
function Inspector(
  props: Pick<DialogProps, "movable" | "resizable" | "maximized"> & {
    tool?: boolean;
  },
) {
  const count = signal(0);
  return (
    <div class="zui-buttons">
      <Button on:click={() => openDialog("inspector", !props.tool)}>
        参照画面を開く
      </Button>
      <Button tone="secondary" on:click={() => count.value++}>
        背景の操作 {count}
      </Button>
      <Dialog {...props} id="inspector" title="音の立ち上がり">
        <div class="zui-feedback">
          <div class="zui-buttons">
            <Button tone="secondary" popovertarget="details-menu">
              表示項目
            </Button>
            <Button on:click={() => openDialog("details")}>詳細を開く</Button>
          </div>
          <div popover="auto" id="details-menu" class="zui-dialog-options">
            <label>
              <input type="checkbox" /> 単位を表示
            </label>
          </div>
          <Dialog id="details" title="時間の単位">
            秒で表示します。
          </Dialog>
          {Array.from({ length: 15 }, (_, i) => (
            <p key={i}>
              測定 {i + 1}　音が強くなるまでの時間　{(i + 1) / 10} 秒
            </p>
          ))}
        </div>
      </Dialog>
    </div>
  );
}
export const Fixed: Story = {
  name: "固定の確認",
  render: () => <Confirmation />,
};
export const Tool: Story = {
  name: "移動のみ・非モーダル",
  render: () => <Inspector movable tool />,
};
export const Flexible: Story = {
  name: "移動とサイズ変更",
  render: () => <Inspector movable resizable />,
};
export const Resize: Story = {
  name: "サイズ変更のみ",
  render: () => <Inspector resizable />,
};
export const Maximized: Story = {
  name: "最大化中",
  render: () => <Inspector maximized movable resizable />,
};
