import type { Story, StoryMeta } from "@takazudo/zudo-sg/stories";
export default {
  title: "Motion",
  category: "操作",
  description: "実際のページを移動して読み込み表示と図解の履歴を試します。",
  usage: '<ClientRouter fallback="swap" />',
} satisfies StoryMeta;
export const Navigation: Story = {
  name: "ページ遷移と図解",
  render: () => (
    <a
      class="zui-button"
      data-zfb-reload=""
      target="_blank"
      rel="noopener"
      href="/recipes/"
    >
      ページ遷移を試す（新しいタブ）
    </a>
  ),
};
