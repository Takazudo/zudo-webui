"use client";
import { computed, signal } from "@takazudo/zfb/zudo-react";
import { Button, Dialog, Notice, Tree, openDialog } from "@takazudo/zudo-webui";

const chapters = [
  {
    id: "adsr",
    label: "ADSR と音の輪郭",
    text: "鍵盤に触れてから指を離したあとまで、音の大きさは刻々と変わります。",
  },
  {
    id: "osc",
    label: "オシレーター",
    text: "音の源はくり返す振動です。波形を切り替えて響きの違いを聴きます。",
  },
  {
    id: "wave",
    label: "波形とフィルターを組み合わせて音の輪郭を整える方法",
    text: "高い音を少しずつ取り除くと、輪郭の柔らかい音になります。",
  },
];
const nodes = [{ id: "basic", label: "音作りの基本", children: chapters }];

export default function App() {
  const theme = signal("system");
  const density = signal("standard");
  const query = signal("");
  const current = signal(chapters[0].id);
  const chapter = computed(() =>
    chapters.find((item) => item.id === current.value)!,
  );
  const expanded = signal(new Set(["basic"]));
  const note = signal("");
  const invalid = signal(false);
  return (
    <main data-theme={theme}>
      <header class="flex flex-wrap items-center">
        <h1>音作りの手引き</h1>
        <label>
          配色
          <select on:change={(e) => (theme.value = e.currentTarget.value)}>
            <option value="system">システム</option>
            <option value="light">ライト</option>
            <option value="dark">ダーク</option>
          </select>
        </label>
        <label>
          操作の密度
          <select on:change={(e) => (density.value = e.currentTarget.value)}>
            <option value="standard">標準</option>
            <option value="compact">コンパクト</option>
          </select>
        </label>
      </header>
      <div class="layout">
        <aside data-density={density}>
          <label>
            目次を検索
            <input
              type="search"
              on:input={(e) => (query.value = e.currentTarget.value)}
            />
          </label>
          <Tree
            id="guide"
            label="目次"
            nodes={nodes}
            query={query}
            expandedIds={expanded}
            onExpandedChange={(ids) => (expanded.value = ids)}
            currentId={current}
            onActivate={(node) => (current.value = node.id)}
          />
        </aside>
        <section>
          <article class="zui-prose">
            <h2>{computed(() => chapter.value.label)}</h2>
            <p>{computed(() => chapter.value.text)}</p>
            <p>音を聴き比べ、違いをメモしましょう。</p>
          </article>
          <form
            data-density={density}
            on:submit={(event) => {
              event.preventDefault();
              const value = String(
                new FormData(event.currentTarget).get("memo"),
              ).trim();
              invalid.value = !value;
              if (!value) {
                event.currentTarget.querySelector("input")?.focus();
                return;
              }
              note.value = value;
              openDialog("saved");
            }}
          >
            <label>
              この手引きのメモ（ページを離れると消えます）
              <input
                name="memo"
                aria-invalid={invalid}
                aria-describedby={computed(() =>
                  invalid.value ? "error" : null,
                )}
                on:input={() => (invalid.value = false)}
              />
            </label>
            <div id="error" hidden={computed(() => !invalid.value)}>
              <Notice tone="error" data-zui-notice-kind="input-error" urgent>
                メモを入力してください。
              </Notice>
            </div>
            <Button type="submit" icon="save">
              保存
            </Button>
            <output>{note}</output>
            <Dialog id="saved" title="メモを保存しました">
              {note}
            </Dialog>
          </form>
        </section>
      </div>
    </main>
  );
}
