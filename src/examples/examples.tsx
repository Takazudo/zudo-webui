"use client";
import { computed, getScope, signal } from "@takazudo/zfb/zudo-react";
import { ThemeToggle } from "@takazudo/zudo-doc/theme-toggle";
import { Button } from "../../ui/button";
import { products, type Product } from "./fixtures";
import { documents, journal } from "./reading";
import { patterns, planner } from "./drawing";

const factories = {
  doc: documents,
  team: journal,
  pattern: patterns,
  plan: planner,
};

export default function Examples({ product }: { product: Product }) {
  const [title, , left, center, story, repository] = products[product];
  const twin = signal(false);
  const density = signal("compact");
  const prose = signal("100");
  const panel = signal("work");
  const ready = signal(false);
  const render = factories[product](() => (panel.value = "work"));
  getScope().onActivate(() => {
    ready.value = true;
  });
  function frame(id: string, mode: string) {
    const slots = render(id);
    const right = slots.right;
    const labels = [
      ["list", left],
      ["work", center],
      ...(right ? [["tools", right.label]] : []),
    ];
    const root = { current: null as HTMLElement | null };
    function switchTo(key: string) {
      panel.value = key;
      requestAnimationFrame(() =>
        root.current
          ?.querySelector<HTMLElement>('[data-region="' + key + '"]')
          ?.focus(),
      );
    }
    return (
      <section
        class="ex-frame"
        aria-label={computed(() =>
          twin.value
            ? mode === "light"
              ? title + "（ライト）"
              : title + "（ダーク）"
            : title,
        )}
        ref={root}
        hidden={computed(() => mode === "dark" && !twin.value)}
        data-theme={computed(() => (twin.value ? mode : null))}
        data-density={density}
        data-prose={prose}
        data-panel={panel}
        on:keydown={(e) => {
          if (
            e.key === "Escape" &&
            !e.defaultPrevented &&
            panel.value !== "work" &&
            !(e.target as Element).closest("dialog")
          )
            switchTo("work");
        }}
      >
        <header class="ex-bar">
          <h2>{title}</h2>
          <span hidden={computed(() => !twin.value)}>
            {mode === "light" ? "ライト" : "ダーク"}
          </span>
          <div class="ex-actions">{slots.actions}</div>
        </header>
        {slots.feedback}
        <nav class="ex-tabs" aria-label="パネル">
          {labels.map(([key, label]) => (
            <button
              type="button"
              data-tab={key}
              aria-pressed={computed(() => String(panel.value === key))}
              on:click={() => switchTo(key)}
            >
              {label}
            </button>
          ))}
        </nav>
        <div
          class="ex-layout"
          on:focusin={(e) => {
            // Keep the focused region exposed if a resize collapses the columns.
            const region = (e.target as Element).closest<HTMLElement>(
              "[data-region]",
            );
            if (region?.dataset.region) panel.value = region.dataset.region;
          }}
        >
          <aside data-region="list" aria-label={left} tabindex={-1}>
            {slots.list}
          </aside>
          <section data-region="work" aria-label={center} tabindex={-1}>
            {slots.work}
          </section>
          {right && (
            <aside data-region="tools" aria-label={right.label} tabindex={-1}>
              {right.content}
            </aside>
          )}
        </div>
        {slots.dialog}
      </section>
    );
  }
  return (
    <main data-ready={ready} class="ex-main">
      <nav class="ex-bar" aria-label="作例の設定" data-density="compact">
        <a href="/docs/products/">← 製品別の作例</a>
        <h1>zudo-webui</h1>
        <div class="ex-actions">
          <label>
            操作
            <select on:change={(e) => (density.value = e.currentTarget.value)}>
              <option value="compact">コンパクト</option>
              <option value="standard">標準</option>
            </select>
          </label>
          {(product === "doc" || product === "team") && (
            <label>
              本文
              <select on:change={(e) => (prose.value = e.currentTarget.value)}>
                {["100", "125", "150"].map((value) => (
                  <option value={value}>{value + "%"}</option>
                ))}
              </select>
            </label>
          )}
          <ThemeToggle
            labels={{
              appearance: "表示設定",
              light: "ライト",
              dark: "ダーク",
              system: "システム",
              systemHelper: "端末に合わせる",
              close: "閉じる",
            }}
          />
          <Button
            tone="secondary"
            aria-pressed={computed(() => String(twin.value))}
            on:click={() => {
              // A desktop side panel may have been the last region with
              // focus. Open a new comparison on the shared work surface.
              if (!twin.value) panel.value = "work";
              twin.value = !twin.value;
            }}
          >
            明暗を並べる
          </Button>
        </div>
      </nav>
      <div class="ex-frames">
        {frame("first", "light")}
        {frame("second", "dark")}
      </div>
      <footer class="ex-bar" data-density="compact">
        <span>サンプルデータです。変更はこの画面内だけに保存されます。</span>
        {[
          story,
          ...(product === "plan" ? ["tree"] : []),
          ...(product === "doc" ? ["notice"] : []),
        ].map((s) => (
          <a href={"/components/" + s + "/"}>{s + " の実例"}</a>
        ))}
        <a href="/docs/products/">適用手順</a>
        <a href={repository}>{title} の実装（GitHub）</a>
      </footer>
    </main>
  );
}
