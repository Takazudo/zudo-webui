import { getScope, signal, computed, Show } from "@takazudo/zfb/zudo-react";
import type { Story, StoryMeta } from "@takazudo/zudo-sg/stories";
import { Notice, UnreadCount } from "./index";
import { Button } from "../button";
import { Icon } from "../icons";
export default {
  usage: '<Notice tone="info">更新があります</Notice>',
  title: "Notice",
  category: "状態",
  description: "通知の種類と、入力を保ったまま再試行する例です。",
} satisfies StoryMeta;
function Examples() {
  const unread = signal(true);
  return (
    <div class="zui-feedback">
      <Notice>リンクをコピーしました</Notice>
      <Notice tone="busy">同期しています…</Notice>
      <Notice tone="info">新しいバージョンがあります</Notice>
      <Notice tone="success">変更を保存しました</Notice>
      <Notice tone="warning">未保存の変更があります</Notice>
      <Notice tone="error">保存に失敗しました</Notice>
      <div class="zui-buttons">
        <span role="status">
          <Icon name="unread" /> お知らせ{" "}
          <Show when={unread} fallback={() => <UnreadCount count={0} />}>
            {() => <UnreadCount count={3} />}
          </Show>
        </span>
        <Button
          tone="secondary"
          on:click={() => (unread.value = !unread.value)}
        >
          {computed(() => (unread.value ? "すべて既読にする" : "未読に戻す"))}
        </Button>
      </div>
    </div>
  );
}
export const States: Story = {
  name: "通知と未読件数",
  render: () => <Examples />,
};

export function SaveExample() {
  const invalid = signal(false);
  const state = signal<"idle" | "busy" | "error" | "success">("idle");
  const busy = computed(() => state.value === "busy");
  const failed = computed(() => state.value === "error");
  const field = { current: null as HTMLInputElement | null };
  let timer = 0;
  let attempts = 0;
  getScope().onCleanup(() => clearTimeout(timer));
  function valid() {
    return Array.from(field.current!.value.trim()).length >= 2;
  }
  function submit(event: SubmitEvent) {
    event.preventDefault();
    if (busy.value) return;
    if (!valid()) {
      invalid.value = true;
      field.current!.focus();
      return;
    }
    invalid.value = false;
    state.value = "busy";
    timer = window.setTimeout(() => {
      state.value = ++attempts === 1 ? "error" : "success";
    }, 600);
  }
  return (
    <form class="zui-save" on:submit={submit}>
      <p>初回は通信エラーになります。入力を残して再試行できます。</p>
      <label for="save-title">タイトル（2文字以上）</label>
      <input
        id="save-title"
        type="text"
        ref={field}
        readonly={busy}
        aria-invalid={computed(() => (invalid.value ? "true" : null))}
        aria-describedby={computed(() => (invalid.value ? "save-error" : null))}
        on:input={() => {
          if (valid()) invalid.value = false;
          if (state.value === "success") state.value = "idle";
        }}
      />
      <Show when={invalid}>
        {() => (
          <Notice id="save-error" tone="error" urgent>
            タイトルを2文字以上で入力してください
          </Notice>
        )}
      </Show>
      <div class="zui-buttons">
        <Button type="submit" disabled={busy}>
          {computed(() =>
            busy.value ? "保存中…" : failed.value ? "再試行" : "保存",
          )}
        </Button>
      </div>
      <Show when={busy}>
        {() => <Notice tone="busy">同期しています…</Notice>}
      </Show>
      <Show when={failed}>
        {() => (
          <Notice tone="error" urgent>
            保存に失敗しました。接続を確認して再試行してください。
          </Notice>
        )}
      </Show>
      <Show when={computed(() => state.value === "success")}>
        {() => <Notice tone="success">変更を保存しました</Notice>}
      </Show>
    </form>
  );
}
export const Retry: Story = {
  name: "入力の修正と再試行",
  render: () => <SaveExample />,
};
