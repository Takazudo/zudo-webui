import type { Story, StoryMeta } from "@takazudo/zudo-sg/stories";
export default {
  title: "Motion",
  category: "操作",
  description: "ZFB の公式サンプルで本文の遷移を確認します。",
  usage: '<ClientRouter fallback="swap" />',
} satisfies StoryMeta;
export const Navigation: Story = {
  name: "ページ遷移",
  render: () => (
    <a
      class="zui-button"
      data-zfb-reload=""
      target="_blank"
      rel="noopener"
      href="https://zfb-example-page-transition.zudolab.dev/"
    >
      公式デモを開く（新しいタブ）
    </a>
  ),
};
