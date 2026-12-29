import { styles } from "./styles";
import { Island } from "@takazudo/zfb";
import ColorSchemeProvider from "@takazudo/zudo-doc/theme/color-scheme-provider";
import Examples from "./examples";
import { products, type Product } from "./fixtures";

export function ExamplePage({ product }: { product?: Product }) {
  const title = product ? products[product][0] : "プロダクトの作例";
  return (
    <html lang="ja">
      <head>
        <meta charset="utf-8" />
        <meta name="viewport" content="width=device-width, initial-scale=1" />
        <title>{title + " ｜ zudo-webui"}</title>
        <ColorSchemeProvider
          cssText=""
          colorMode={{ defaultMode: "light", respectPrefersColorScheme: true }}
        />
        <style rawHtml={styles} />
      </head>
      <body class="ex zui-ui">
        {product ? (
          <Island when="load">
            <Examples product={product} />
          </Island>
        ) : (
          <main class="ex-index">
            <a href="/">← zudo-webui</a>
            <h1>{title}</h1>
            <p>
              余白や配色を変えながら、文章と図の見え方を比べます。編集内容はこの画面を離れると消えます。
            </p>
            <nav aria-label="作例">
              {Object.entries(products).map(([id, [name, description]]) => (
                <a href={"/examples/" + id + "/"}>
                  <strong>{name}</strong>
                  {description}
                </a>
              ))}
            </nav>
            <a href="/recipes/">ページ遷移のレシピ</a>　
            <a href="/components/motion/">Motion の実例</a>
          </main>
        )}
      </body>
    </html>
  );
}
