import { Island } from "@takazudo/zfb";
import App from "../src/App";

export default function Page() {
  return (
    <html lang="ja">
      <head>
        <meta charset="utf-8" />
        <meta name="viewport" content="width=device-width, initial-scale=1" />
        <title>音作りの手引き</title>
      </head>
      <body class="zui-ui">
        <Island when="load">
          <App />
        </Island>
      </body>
    </html>
  );
}
