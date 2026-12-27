import type { Story, StoryMeta } from "@takazudo/zudo-sg/stories";

const meta: StoryMeta = {
  title: "Density",
  category: "基本",
  description: "周囲の余白を切り替えても、本文と内側の操作の大きさを保ちます。",
  usage:
    '<section data-density="compact"><article class="zui-prose"><div data-density="standard">…</div></article></section>',
};
export default meta;

export function DensitySample() {
  return (
    <section class="zui-sample" data-density="compact">
      <a class="zui-action" href="/tokens/">
        トークンを見る
      </a>
      <article class="zui-prose">
        <h2>画面の密度</h2>
        <p>一覧では間隔を詰めて、たくさんの項目を見渡せます。</p>
        <p>本文の文字と行間はそのままです。</p>
        <div data-density="standard">
          <a class="zui-action" href="/components/">
            コンポーネントの表示と操作を確認する
          </a>
        </div>
      </article>
    </section>
  );
}
export const Nested: Story = {
  name: "入れ子の密度",
  render: () => <DensitySample />,
};
