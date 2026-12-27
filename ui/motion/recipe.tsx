import { Island } from "@takazudo/zfb";
import { ClientRouter } from "@takazudo/zfb-runtime";
import ColorSchemeProvider from "@takazudo/zudo-doc/theme/color-scheme-provider";
import RecipeNavigation from "./navigation";
import { Chart } from "./chart";
import { Notice } from "../notice";

export function Recipe({ release = false }: { release?: boolean }) {
  const title = release ? "Release と音の余韻" : "Attack と音の立ち上がり";
  const path = release ? "/recipes/" : "/recipes/release/";
  return (
    <html lang="ja">
      <head>
        <meta charset="utf-8" />
        <meta name="viewport" content="width=device-width, initial-scale=1" />
        <title>{title + " · zudo-webui"}</title>
        <ColorSchemeProvider
          cssText=""
          colorMode={{ defaultMode: "light", respectPrefersColorScheme: true }}
        />
        <ClientRouter fallback="swap" />
      </head>
      <body class="zui-recipe zui-ui" data-motion-shell="envelope-v1">
        <header>
          <nav aria-label="ページ遷移">
            <a data-zfb-reload="" href="/">
              ← zudo-webui
            </a>
            <span>ページ遷移</span>
            <button
              type="button"
              data-theme-toggle=""
              class="zui-button"
              data-tone="secondary"
            >
              明暗を切替
            </button>
          </nav>
        </header>
        <section aria-label="遷移の試し方">
          <div class="zui-buttons">
            <strong>Page transitions</strong>
            <span>zfb 10.2.0</span>
          </div>
          <p>
            記事を移動すると本文だけが入れ替わります。遅い遷移では 120ms
            後に読み込みを表示します。図解は開いたまま切り替えられます。
          </p>
          <a
            data-inspect=""
            href="#attack"
            class="zui-button"
            data-tone="secondary"
          >
            図解を開く
          </a>
        </section>
        <main tabindex={-1} class="zui-prose">
          <div>Sound Design　 /　{release ? "02" : "01"}　—　シンセ入門</div>
          <h1>{title}</h1>
          <p>
            {release
              ? "鍵盤を離した瞬間、音はどんなふうに消えていくでしょう。リリースを長くすると、次の音に前の音が重なります。"
              : "鍵盤を押してから、音がいちばん大きくなるまでの時間をアタックと呼びます。楽器を変えずに、音の出だしだけを調整してみましょう。"}
          </p>
          <Chart current={release ? "release" : "attack"} />
          <div class="zui-buttons">
            <a class="zui-button" href={path}>
              {release ? "前の記事へ" : "次の記事へ"}
            </a>
            <a
              class="zui-button"
              data-tone="secondary"
              data-slow=""
              href={path}
            >
              1.5 秒かけて移動
            </a>
          </div>
        </main>
        <template id="recipe-error">
          {/* ClientRouter already announces the failed document's title. */}
          <Notice announce={false} tone="error">
            記事を読み込めませんでした。
          </Notice>
          <button type="button" class="zui-button" data-retry="">
            再試行
          </button>
        </template>
        <Island
          when="load"
          persist="recipe-navigation"
          ssrFallback={<span id="attack">図解の操作を準備しています</span>}
        >
          <RecipeNavigation />
        </Island>
      </body>
    </html>
  );
}
