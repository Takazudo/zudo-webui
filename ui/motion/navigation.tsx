"use client";
import { getScope } from "@takazudo/zfb/zudo-react";
import { navigate, syncHistoryEntry } from "@takazudo/zfb-runtime";
import { Dialog, openDialog } from "../dialog";
import { Icon } from "../icons";
import { Button } from "../button";
import { Chart } from "./chart";
import { installMotion } from "./index";
import { prepareRecipe } from "./recipe-loader";
const stages = [
  [
    "attack",
    "Attack",
    "立ち上がりの長さ。短くすると、鍵盤を押した瞬間に音が強くなります。",
  ],
  [
    "decay",
    "Decay",
    "いちばん強い音から、鍵盤を押している間の音量まで下がる時間です。",
  ],
  [
    "release",
    "Release",
    "鍵盤を離してから音が消えるまでの長さ。余韻の印象が変わります。",
  ],
] as const;

export default function RecipeNavigation() {
  function reconcile() {
    const panel = document.querySelector<HTMLDialogElement>("#figures")!;
    const stage = stages.find(([name]) => name === location.hash.slice(1));
    if (!stage) {
      if (panel.open) {
        panel.close();
        document
          .querySelector<HTMLElement>("[data-inspect]")
          ?.focus({ preventScroll: true });
      }
      return;
    }
    if (!panel.open) openDialog("figures");
    for (const [name] of stages)
      document
        .getElementById("stage-" + name)!
        .setAttribute("aria-pressed", String(name === stage[0]));
    panel.querySelector<HTMLElement>(".zui-envelope")!.dataset.current =
      stage[0];
    const output = panel.querySelector("output")!;
    if (output.textContent !== stage[2]) output.textContent = stage[2];
  }
  function dismiss() {
    if (history.state?.recipeDialog) history.back();
    else {
      syncHistoryEntry(location.pathname + location.search, { replace: true });
      reconcile();
    }
  }
  function select(name: string) {
    syncHistoryEntry("#" + name, {
      replace: true,
      state: { recipeDialog: !!history.state?.recipeDialog },
    });
    reconcile();
  }
  getScope().onActivate(() => {
    const lifetime = new AbortController();
    const { signal } = lifetime;
    const theme = () =>
      document.querySelector<HTMLButtonElement>("[data-theme-toggle]")!;
    const root = document.documentElement;
    function paint() {
      theme().textContent =
        root.dataset.theme === "dark" ? "ライトに切替" : "ダークに切替";
    }
    document.addEventListener(
      "click",
      (event) => {
        if (
          !(event.target instanceof Element) ||
          !event.target.closest("[data-theme-toggle]")
        )
          return;
        root.dataset.theme = root.dataset.theme === "dark" ? "light" : "dark";
        root.style.colorScheme = root.dataset.theme;
        paint();
      },
      { signal },
    );
    paint();
    const dispose = installMotion({
      indicator: document.getElementById("route-status")!,
      prepare: prepareRecipe,
      afterSwap: () => {
        paint();
        reconcile();
      },
    });
    window.addEventListener("popstate", reconcile, { signal });
    window.addEventListener("hashchange", reconcile, { signal });
    document.addEventListener(
      "click",
      (e) => {
        if (
          e.defaultPrevented ||
          e.button ||
          e.ctrlKey ||
          e.altKey ||
          e.shiftKey ||
          e.metaKey ||
          !(e.target instanceof Element)
        )
          return;
        if (e.target.closest("[data-retry]")) {
          void navigate(location.pathname + location.search, {
            history: "replace",
          });
          return;
        }
        const link = e.target.closest<HTMLAnchorElement>("a[data-inspect]");
        if (
          !link ||
          link.target ||
          link.hasAttribute("download") ||
          link.origin !== location.origin
        )
          return;
        e.preventDefault();
        void navigate(link.href, { state: { recipeDialog: true } }).then(
          reconcile,
        );
      },
      { signal, capture: true },
    );
    reconcile();
    return () => {
      lifetime.abort();
      dispose();
    };
  });
  return (
    <div>
      <Dialog
        id="figures"
        title="ADSR の図解"
        movable
        resizable
        onDismiss={dismiss}
      >
        <div class="zui-buttons">
          {stages.map(([name, label]) => (
            <Button
              key={name}
              tone="secondary"
              id={"stage-" + name}
              on:click={() => select(name)}
            >
              {label}
            </Button>
          ))}
        </div>
        <Chart />
        <output aria-live="polite" />
        <small>左上で移動、右下でサイズ変更。矢印キーでも操作できます。</small>
      </Dialog>
      <div id="route-status" role="status" hidden>
        <Icon name="busy" />
        記事を読み込んでいます…
      </div>
    </div>
  );
}
