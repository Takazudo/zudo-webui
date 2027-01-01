import {
  getScope,
  computed,
  signal,
  For,
  Show,
} from "@takazudo/zfb/zudo-react";
import { Button } from "../../ui/button";
import { Notice } from "../../ui/notice";
import { Chart } from "./chart";
import { documentsById, library, posts } from "./fixtures";
import { selection, type Slots } from "./shared";

export function documents() {
  const tree = selection(
    "3",
    library.map((item) => item.id),
  );
  const drafts = documentsById.map(([title, body]) => {
    const source = "# " + title + "\n\n" + body;
    return {
      body: signal(source),
      saved: signal(source),
      failed: signal(false),
      success: signal(false),
    };
  });
  const page = () => drafts[Number(tree.current.value)];
  const text = computed(() => page().body.value);
  const mode = signal("分割");
  getScope().onActivate(() => {
    if (matchMedia("(max-width: 34em)").matches) mode.value = "プレビュー";
  });
  const blocks = computed(() =>
    text.value.split(/\n\s*\n/).map((line, index) => ({ line, index })),
  );
  function save(fail: boolean) {
    const draft = page();
    draft.failed.value = fail;
    draft.success.value = !fail;
    if (!fail) draft.saved.value = text.value;
  }
  // Both frames mirror the same state. Only the first owns live announcements.
  return (id: string): Slots => ({
    list: tree.list(
      id,
      library.map((section) => ({
        ...section,
        href: "#" + id + "/" + section.id,
      })),
    ),
    actions: (
      <>
        <span>
          {computed(() =>
            page().saved.value === text.value ? "保存済み" : "未保存",
          )}
        </span>
        <Button tone="secondary" on:click={() => save(true)}>
          失敗を試す
        </Button>
        <Button icon="save" on:click={() => save(false)}>
          {computed(() => (page().failed.value ? "再試行" : "保存"))}
        </Button>
      </>
    ),
    feedback: (
      <>
        <Show when={computed(() => page().failed.value)}>
          {() => (
            <Notice announce={id !== "second"} tone="error" urgent>
              保存に失敗しました。入力を残しています。
            </Notice>
          )}
        </Show>
        <Show when={computed(() => page().success.value)}>
          {() => (
            <Notice announce={id !== "second"} tone="success">
              このページを保存しました。
            </Notice>
          )}
        </Show>
      </>
    ),
    work: (
      <>
        <div class="ex-bar">
          <span>
            {computed(() => documentsById[Number(tree.current.value)][0])}
          </span>
          <div class="ex-tabs" aria-label="表示方法" role="group">
            {["編集", "分割", "プレビュー"].map((label) => (
              <button
                type="button"
                aria-pressed={computed(() => String(label === mode.value))}
                on:click={() => (mode.value = label)}
              >
                {label}
              </button>
            ))}
          </div>
        </div>
        <div class="ex-panes">
          <label
            class="ex-edit"
            hidden={computed(() => mode.value === "プレビュー")}
          >
            <span>Markdown</span>
            <For
              each={computed(() => [Number(tree.current.value)])}
              by={(i) => i}
            >
              {(i) => (
                <textarea
                  aria-label="Markdown 本文"
                  modelValue={drafts[i.value].body}
                  spellcheck="false"
                  on:input={() => {
                    page().success.value = false;
                  }}
                />
              )}
            </For>
          </label>
          <div
            hidden={computed(() => mode.value === "編集")}
            class="ex-preview"
          >
            <div>プレビュー</div>
            <article class="zui-prose">
              <For each={blocks} by={(block) => block.index + ":" + block.line}>
                {(block) => {
                  const line = block.value.line;
                  if (line.startsWith("# ")) return <h1>{line.slice(2)}</h1>;
                  if (line.startsWith("## ")) return <h2>{line.slice(3)}</h2>;
                  if (line === "![ADSR](envelope.svg)") return <Chart />;
                  return <p>{line || "本文がありません。"}</p>;
                }}
              </For>
            </article>
          </div>
        </div>
        <div class="ex-foot">
          {computed(() => Array.from(text.value).length + " 文字")}　Markdown
        </div>
      </>
    ),
  });
}

function Rack() {
  return (
    <figure>
      <svg
        role="img"
        aria-label="音の通り道を示す五つのモジュール"
        viewBox="0 0 600 180"
      >
        {["VCO", "VCF", "VCA", "EG", "OUT"].map((name, i) => (
          <g transform={"translate(" + 120 * i + " 0)"}>
            <rect
              x="2"
              y="2"
              width="116"
              height="176"
              fill={i === 2 ? "currentColor" : "none"}
              stroke="currentColor"
            />
            <g fill={i === 2 ? "var(--color-zui-bg)" : "currentColor"}>
              <text x="60" y="31" text-anchor="middle">
                {name}
              </text>
              {[0, 1, 2, 3].map((j) => (
                <g
                  transform={
                    "translate(" +
                    (36 + 48 * (j % 2)) +
                    " " +
                    (65 + 45 * Math.floor(j / 2)) +
                    ")"
                  }
                >
                  <circle r="17" />
                  <path
                    d="M0 -5V-15"
                    transform={"rotate(" + (i * 73 + j * 46) + ")"}
                    stroke={i === 2 ? "currentColor" : "var(--color-zui-bg)"}
                    stroke-width="3"
                  />
                </g>
              ))}
              {[30, 60, 90].map((x) => (
                <circle cx={x} cy="152" r="8" />
              ))}
            </g>
          </g>
        ))}
      </svg>
      <figcaption>音の入口から出力まで</figcaption>
    </figure>
  );
}

export function journal(revealArticle: () => void) {
  const index = signal(0);
  const search = signal("");
  const term = computed(() => search.value.trim().toLowerCase());
  const savedOnly = signal(false);
  const entries = posts.map((post, i) => ({
    post,
    saved: signal(i === 1),
    draft: signal(""),
    comments: signal(
      i === 0 ? ["Nao　録音した音も聴きたいです。"] : ([] as string[]),
    ),
    feedback: signal(""),
    invalid: signal(false),
  }));
  const matches = entries.map((entry) =>
    computed(
      () =>
        (!savedOnly.value || entry.saved.value) &&
        entry.post.join(" ").toLowerCase().includes(term.value),
    ),
  );
  const current = () => entries[index.value];
  const field = (n: number) => computed(() => current().post[n]);
  const count = computed(
    () => "コメント（" + current().comments.value.length + "）",
  );
  function add(id: string, submit: HTMLButtonElement) {
    const entry = current();
    if (!entry.draft.value.trim()) {
      entry.invalid.value = true;
      entry.feedback.value = "";
      document.getElementById(id + "comment")?.focus();
      return;
    }
    entry.invalid.value = false;
    entry.comments.value = [
      ...entry.comments.value,
      "あなた　" + entry.draft.value.trim(),
    ];
    entry.draft.value = "";
    entry.feedback.value = "コメントを追加しました。";
    // The new paragraph can push the focused button below the reader.
    requestAnimationFrame(() => {
      if (document.activeElement === submit)
        submit.scrollIntoView({ block: "nearest", inline: "nearest" });
    });
  }
  return (id: string): Slots => {
    function jump(key: string) {
      revealArticle();
      requestAnimationFrame(() => {
        const target = document.getElementById(id + key)!;
        target.focus();
        target.scrollIntoView({ block: "nearest" });
      });
    }
    return {
      actions: (
        <Button
          icon="save"
          aria-pressed={computed(() => String(current().saved.value))}
          on:click={() => {
            const entry = current();
            entry.saved.value = !entry.saved.value;
            entry.feedback.value = entry.saved.value
              ? "記事を保存しました。"
              : "保存を解除しました。";
          }}
        >
          {computed(() =>
            current().saved.value ? "保存を解除" : "記事を保存",
          )}
        </Button>
      ),
      list: (
        <>
          <label>
            記事を検索
            <input type="search" modelValue={search} />
          </label>
          {[false, true].map((filter) => (
            <button
              class="ex-row"
              aria-pressed={computed(() => String(savedOnly.value === filter))}
              on:click={() => (savedOnly.value = filter)}
            >
              {filter ? "保存した記事" : "すべての記事"}
            </button>
          ))}
          <h3>記事一覧</h3>
          {entries.map((entry, i) => (
            <button
              class="ex-row"
              hidden={computed(() => !matches[i].value)}
              aria-current={computed(() => (index.value === i ? "page" : null))}
              on:click={() => {
                index.value = i;
                document.getElementById(id + "reader")!.scrollTop = 0;
              }}
            >
              {entry.post[0]}
            </button>
          ))}
          <p
            role={id === "second" ? undefined : "status"}
            hidden={computed(() => matches.some((match) => match.value))}
          >
            {computed(() =>
              term.value
                ? "該当する記事がありません。"
                : "保存した記事はありません。",
            )}
          </p>
        </>
      ),
      feedback: (
        <Show when={computed(() => !!current().feedback.value)}>
          {() => (
            <Notice announce={id !== "second"} tone="info">
              {computed(() => current().feedback.value)}
            </Notice>
          )}
        </Show>
      ),
      work: (
        <>
          <div class="ex-reader" id={id + "reader"}>
            <article class="zui-prose">
              <div class="ex-kicker">Studio Journal　/　{field(1)}</div>
              <h1>{field(0)}</h1>
              <div class="ex-byline">
                {field(2)}　{field(3)} 公開
              </div>
              <p>{field(4)}</p>
              <p>{field(5)}</p>
              <Show when={computed(() => index.value === 0)}>
                {() => <Rack />}
              </Show>
              {[6, 8].map((key) => (
                <>
                  <h2 id={id + key} tabindex={-1}>
                    {field(key)}
                  </h2>
                  <p>{field(key + 1)}</p>
                </>
              ))}
              <section class="ex-comments">
                <h2 id={id + "reply"} tabindex={-1}>
                  {count}
                </h2>
                <For
                  each={computed(() =>
                    current().comments.value.map((text, i) => ({ text, i })),
                  )}
                  by={(item) => item.i}
                >
                  {(item) => <p>{computed(() => item.value.text)}</p>}
                </For>
                <div class="ex-reply zui-ui" data-density="standard">
                  <label>
                    コメントを書く
                    <For each={computed(() => [index.value])} by={(i) => i}>
                      {(i) => (
                        <textarea
                          id={id + "comment"}
                          aria-invalid={computed(() =>
                            String(current().invalid.value),
                          )}
                          aria-describedby={computed(() =>
                            current().invalid.value ? id + "error" : null,
                          )}
                          rows={3}
                          modelValue={entries[i.value].draft}
                          on:input={(event) => {
                            current().feedback.value = "";
                            if (event.currentTarget.value.trim())
                              current().invalid.value = false;
                          }}
                        />
                      )}
                    </For>
                  </label>
                  <Show when={computed(() => current().invalid.value)}>
                    {() => (
                      <Notice
                        announce={id !== "second"}
                        id={id + "error"}
                        tone="error"
                        urgent
                        data-zui-notice-kind="input-error"
                      >
                        コメントを入力してください。
                      </Notice>
                    )}
                  </Show>
                  <Button on:click={(event) => add(id, event.currentTarget)}>
                    追加
                  </Button>
                </div>
              </section>
            </article>
          </div>
        </>
      ),
      right: {
        label: "目次",
        content: (
          <>
            <h3>目次</h3>
            {["6", "8", "reply"].map((key) => (
              <button class="ex-row" on:click={() => jump(key)}>
                {key === "reply" ? count : field(Number(key))}
              </button>
            ))}
          </>
        ),
      },
    };
  };
}
