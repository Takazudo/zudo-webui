import { styles } from "./styles";
import { Island } from "@takazudo/zfb";
import ColorSchemeProvider from "@takazudo/zudo-doc/theme/color-scheme-provider";
import Examples from "./examples";
import { products, type Product } from "./fixtures";

export function ExamplePage({ product }: { product: Product }) {
  const title = products[product][0];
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
        <Island when="load">
          <Examples product={product} />
        </Island>
      </body>
    </html>
  );
}
