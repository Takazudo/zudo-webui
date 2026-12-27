import type { Story, StoryMeta } from "@takazudo/zudo-sg/stories";
import { Button } from "./index";
import { signal } from "@takazudo/zfb/zudo-react";
export default {
  usage: '<Button icon="save">保存</Button>',
  title: "Button",
  category: "操作",
  description: "文言とアイコンで操作と結果を伝えます。",
} satisfies StoryMeta;
function Actions() {
  const result = signal("");
  return (
    <div class="zui-feedback">
      <div class="zui-buttons">
        <Button
          icon="save"
          on:click={() => (result.value = "変更を保存しました")}
        >
          保存
        </Button>
        <Button
          tone="secondary"
          on:click={() => (result.value = "キャンセルしました")}
        >
          キャンセル
        </Button>
        <Button
          tone="destructive"
          icon="delete"
          on:click={() => (result.value = "下書きを削除しました")}
        >
          下書きを削除
        </Button>
        <Button
          tone="secondary"
          icon="copy"
          label="リンクをコピー"
          on:click={() => (result.value = "リンクをコピーしました")}
        />
        <Button disabled>追加</Button>
        <Button busy>保存中…</Button>
      </div>
      <output>{result}</output>
    </div>
  );
}
export const ActionsDemo: Story = {
  name: "基本・無効・処理中",
  render: () => <Actions />,
};
