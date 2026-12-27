import type { JSX } from "@takazudo/zfb/zudo-react/jsx-runtime";
import { Island } from "@takazudo/zfb";
import ColorSchemeProvider from "@takazudo/zudo-doc/theme/color-scheme-provider";
import { ThemeToggle } from "@takazudo/zudo-doc/theme-toggle";
import grid from "@takazudo/zudo-icons/styles/rounded/icons/grid";
import palette from "@takazudo/zudo-icons/styles/rounded/icons/palette";
import book from "@takazudo/zudo-icons/styles/rounded/icons/book-open";
import { toSVG } from "@takazudo/zudo-icons/svg";
import "./lib/_zudo-sg-islands";
import { BodyEndIslands } from "./lib/_body-end-islands";
import { DensitySample } from "../ui/density/density.stories";

export const frontmatter = { title: "zudo-webui" };

export default function IndexPage(): JSX.Element {
  return (
    <html lang="ja">
      <head>
        <meta charset="utf-8" />
        <meta name="viewport" content="width=device-width, initial-scale=1" />
        <noscript>
          <style
            rawHtml={
              ".zui-demo fieldset, .zui-caption, .zui-home header [data-zd-theme-menu] { display: none }"
            }
          />
        </noscript>
        <title>zudo-webui ｜ UI リファレンス</title>
        <ColorSchemeProvider
          cssText=""
          colorMode={{ defaultMode: "light", respectPrefersColorScheme: true }}
        />
      </head>
      <body class="zui-home zui-ui">
        <header>
          <span class="zui-brand">zudo-webui</span>
          <Island when="load">
            <ThemeToggle
              labels={{
                appearance: "表示設定",
                light: "ライト",
                dark: "ダーク",
                system: "システム",
                systemHelper: "端末の設定に合わせる",
                close: "閉じる",
              }}
            />
          </Island>
        </header>
        <main>
          <div>
            <h1>UI リファレンス</h1>
            <p>配色と余白、文字の大きさを確かめられます。</p>
            <nav aria-label="リファレンス">
              <a href="/docs/getting-started/">
                <span class="zui-symbol" rawHtml={toSVG(book)} />
                使い方
              </a>
              <a href="/components/">
                <span class="zui-symbol" rawHtml={toSVG(grid)} />
                コンポーネント
              </a>
              <a href="/tokens/">
                <span class="zui-symbol" rawHtml={toSVG(palette)} />
                デザイントークン
              </a>
            </nav>
          </div>
          <section aria-label="密度の比較">
            <div class="zui-demo">
              <div>
                <h2>操作の密度</h2>
                <fieldset aria-label="外側の密度">
                  <label>
                    <input
                      type="radio"
                      name="density"
                      value="compact"
                      checked
                    />
                    コンパクト
                  </label>
                  <label>
                    <input type="radio" name="density" value="standard" />
                    標準
                  </label>
                </fieldset>
              </div>
              <DensitySample />
            </div>
            <p class="zui-caption">
              上のボタンと余白が変わります。本文内のボタンは常に標準です。
            </p>
            <script
              rawHtml={`document.querySelector('.zui-demo').addEventListener('change',function(event){
            if(event.target.name==='density') this.querySelector('.zui-sample').dataset.density=event.target.value
          })`}
            />
          </section>
        </main>
        <BodyEndIslands />
      </body>
    </html>
  );
}
