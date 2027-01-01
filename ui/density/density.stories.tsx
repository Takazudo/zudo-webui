import type { Story, StoryMeta } from "@takazudo/zudo-sg/stories";

const meta: StoryMeta = {
  title: "Density",
  category: "基本",
  description: "周囲の余白を切り替えても、本文と内側の操作の大きさを保ちます。",
  usage:
    '<section data-density="compact"><article class="zui-prose"><div data-density="standard">…</div></article></section>',
};
export default meta;

type Options = { density: "compact" | "standard" };

export function DensitySample({ density = "compact" }: Partial<Options> = {}) {
  return (
    <section class="zui-sample" data-density={density}>
      <nav class="zui-sample-tools" aria-label="表示の確認">
        <a class="zui-action" href="/tokens/">
          トークンを見る
        </a>
        <a
          class="zui-button"
          data-tone="secondary"
          href="/docs/getting-started/layout/"
        >
          余白の設計
        </a>
      </nav>
      <article class="zui-prose">
        <h2>画面の密度</h2>
        <p>一覧では間隔を詰めて、たくさんの項目を見渡せます。</p>
        <p>
          本文の文字と行間はそのままです。読み進めながら資料と照らし合わせるときも、見出しの大きさや段落の間隔を保ちます。本文の下の操作は、いつでも標準の大きさで使えます。
        </p>
        <div data-density="standard">
          <a class="zui-action" href="/components/">
            コンポーネントの表示と操作を確認する
          </a>
        </div>
      </article>
    </section>
  );
}
export const Nested: Story<Options> = {
  name: "入れ子の密度",
  controls: [
    {
      type: "select",
      prop: "density",
      label: "ツールバーの密度",
      options: ["compact", "standard"],
      defaultValue: "compact",
    },
  ],
  render: (args) => <DensitySample density={args?.density} />,
};
