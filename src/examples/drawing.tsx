import {
  For,
  getScope,
  computed,
  signal,
  Show,
} from "@takazudo/zfb/zudo-react";
import { Button } from "../../ui/button";
import { Dialog, openDialog } from "../../ui/dialog";
import { Notice } from "../../ui/notice";
import { pages, siteTree } from "./fixtures";
import { artwork, motifs, palettes } from "./art";
import { selection, zoomControl, type Slots } from "./shared";

export function patterns() {
  const seed = signal("27");
  const rows = signal(4);
  const motif = signal(0);
  const palette = signal(0);
  const { zoom, buttons } = zoomControl();
  const invalid = computed(() => !/^\d{1,6}$/.test(seed.value));
  const art = (n: number, tiles: number) =>
    artwork(invalid.value ? 0 : Number(seed.value), tiles, n, palette.value);
  const svg = computed(() => art(motif.value, rows.value));
  function download() {
    if (invalid.value) return;
    const link = document.createElement("a");
    link.download = "pattern-" + (motif.value + 1) + "-" + seed.value + ".svg";
    link.href = URL.createObjectURL(
      new Blob([svg.value], { type: "image/svg+xml" }),
    );
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 3000);
  }
  return (id: string): Slots => {
    const errorId = id + "-seed-error";
    const range = { current: null as HTMLInputElement | null };
    getScope().effect(() => {
      const count = rows.value;
      if (range.current) range.current.value = String(count);
    });
    return {
      actions: (
        <Button disabled={invalid} on:click={download}>
          SVG 書き出し
        </Button>
      ),
      list: (
        <>
          <h3>パターン</h3>
          <div class="ex-gallery">
            {motifs.map((name, i) => (
              <button
                class="ex-row"
                aria-pressed={computed(() => String(motif.value === i))}
                on:click={() => (motif.value = i)}
              >
                <span aria-hidden="true" rawHtml={computed(() => art(i, 4))} />
                {name}
              </button>
            ))}
          </div>
        </>
      ),
      work: (
        <>
          <div class="ex-bar">
            <strong>{computed(() => motifs[motif.value])}</strong>
            <div class="ex-actions">
              <Button
                tone="secondary"
                icon="retry"
                on:click={() =>
                  (seed.value = String(
                    ((invalid.value ? 0 : Number(seed.value)) * 37 + 73) %
                      1000000,
                  ))
                }
              >
                再生成
              </Button>
              {buttons()}
            </div>
          </div>
          <div class="ex-surface">
            <div
              class="ex-art"
              role="img"
              aria-label="生成した図柄"
              style={computed(() => ({ width: zoom.value * 0.87 + "%" }))}
              rawHtml={svg}
            />
          </div>
          <div class="ex-foot">1200 × 800 px　SVG　Seed {seed}</div>
        </>
      ),
      right: {
        label: "設定",
        content: (
          <>
            <h3>パターン設定</h3>
            <label>
              繰り返し　{computed(() => rows.value * 1.5 + " × " + rows.value)}
              <input
                type="range"
                min="2"
                max="12"
                step="2"
                ref={range}
                value={rows.value}
                on:input={(e) => (rows.value = Number(e.currentTarget.value))}
              />
            </label>
            <label>
              シード
              <input
                type="text"
                inputmode="numeric"
                aria-invalid={computed(() => String(invalid.value))}
                aria-describedby={computed(() =>
                  invalid.value ? errorId : null,
                )}
                modelValue={seed}
              />
            </label>
            <Show when={invalid}>
              {() => (
                <Notice
                  announce={id !== "second"}
                  id={errorId}
                  tone="error"
                  data-zui-notice-kind="input-error"
                >
                  0〜999999 の整数を入力してください。仮に 0 で表示しています。
                </Notice>
              )}
            </Show>
            <h3>配色</h3>
            {palettes.map(([name, ...colors], i) => (
              <button
                class="ex-row"
                aria-pressed={computed(() => String(palette.value === i))}
                on:click={() => (palette.value = i)}
              >
                {name}
                <span class="ex-swatches">
                  {colors.map((color) => (
                    <span style={{ background: color }} />
                  ))}
                </span>
              </button>
            ))}
            <h3>使用色</h3>
            <p>{computed(() => palettes[palette.value].slice(1).join("　"))}</p>
            <Button
              tone="secondary"
              on:click={() => {
                seed.value = "27";
                rows.value = 4;
                motif.value = palette.value = 0;
                zoom.value = 100;
              }}
            >
              設定を初期化
            </Button>
          </>
        ),
      },
    };
  };
}

export function planner() {
  const tree = selection("1", ["0", "1", "2", "3"]);
  const minimum = signal(50);
  const { buttons, zoom } = zoomControl(minimum);
  // A coarse pointer needs 44px even at the lowest physical zoom.
  getScope().onActivate(() => {
    const pointer = matchMedia("(pointer: coarse)");
    function sync() {
      minimum.value = pointer.matches ? 75 : 50;
      zoom.value = Math.max(minimum.value, zoom.value);
    }
    sync();
    pointer.addEventListener("change", sync);
    return () => pointer.removeEventListener("change", sync);
  });
  const notes = pages.map((p) => signal(p.label + "の構成を確認する。"));
  const confirmed = pages.map((_, i) => signal(i < 2));
  const index = () => Number(tree.current.value);
  const current = () => pages[index()];

  return (id: string): Slots => {
    const area = { current: null as HTMLDivElement | null };
    const fit = signal(1);
    const scale = () =>
      ((minimum.value === 75 ? 1 : fit.value) * zoom.value) / 100;
    function centerSelection() {
      const surface = area.current;
      if (!surface?.clientWidth) return;
      const point = current();
      surface.scrollLeft = (point.x + 91) * scale() - surface.clientWidth / 2;
      surface.scrollTop = point.y * scale() - surface.clientHeight / 2;
    }
    getScope().effect(() => {
      void tree.current.value;
      void scale();
      if (!area.current) return;
      const frame = requestAnimationFrame(centerSelection);
      return () => cancelAnimationFrame(frame);
    });
    getScope().onActivate(() => {
      const observer = new ResizeObserver(([box]) => {
        if (box.contentRect.width)
          fit.value = Math.min(1, box.contentRect.width / 706);
        centerSelection();
      });
      observer.observe(area.current!);
      return () => observer.disconnect();
    });
    const nodes = siteTree(id);
    const tool = id + "-tool";
    function details() {
      return (
        <>
          <h3>{computed(() => current().label)}</h3>
          <p>{computed(() => current().path)}</p>
          <For each={computed(() => [index()])} by={(i) => i}>
            {(i) => (
              <>
                <label>
                  説明
                  <textarea rows={4} modelValue={notes[i.value]} />
                </label>
                <label class="ex-check">
                  <input type="checkbox" modelChecked={confirmed[i.value]} />
                  構成を確定
                </label>
              </>
            )}
          </For>
        </>
      );
    }
    return {
      list: tree.list(id, nodes),
      actions: (
        <Button on:click={() => openDialog(tool, false)}>詳細ツール</Button>
      ),
      work: (
        <>
          <div class="ex-bar">
            <strong>サイトマップ</strong>
            {buttons()}
          </div>
          <div class="ex-surface" ref={area}>
            <div
              class="ex-map-size"
              style={computed(() => ({
                width: 706 * scale() + "px",
                height: 549 * scale() + "px",
              }))}
            >
              <div
                class="ex-map"
                style={computed(() => ({
                  transform: "scale(" + scale() + ")",
                }))}
              >
                <svg width="706" height="549" aria-hidden="true">
                  {pages.slice(1).map((child) => {
                    const parent = pages[child.parent];
                    return (
                      <path
                        d={
                          "M" +
                          (parent.x + 182) +
                          " " +
                          parent.y +
                          "h28V" +
                          child.y +
                          "h28"
                        }
                        fill="none"
                        stroke="currentColor"
                        stroke-width="1.6"
                      />
                    );
                  })}
                </svg>
                {pages.map((node) => (
                  <button
                    type="button"
                    class="ex-node"
                    style={{ left: node.x + "px", top: node.y - 31 + "px" }}
                    aria-pressed={computed(() => String(current() === node))}
                    on:click={() => tree.select(node.id, nodes)}
                  >
                    <span>
                      {node.label}
                      {computed(() =>
                        confirmed[Number(node.id)].value ? "　✓" : "",
                      )}
                    </span>
                    <small>{node.path}</small>
                  </button>
                ))}
              </div>
            </div>
          </div>
          <div class="ex-foot">
            10 ページ　選択中　{computed(() => current().path)}
          </div>
        </>
      ),
      right: { label: "詳細", content: details() },
      dialog: (
        <Dialog id={tool} title="ページの詳細" movable resizable>
          {details()}
        </Dialog>
      ),
    };
  };
}
