# 操作と画面遷移

## 組み込み

- `ui/button` は Button と ButtonProps を公開します。初期値は type="button" です。アイコンだけなら icon と label を指定してください。busy のときは「保存中…」などの文言を渡します。
- `ui/notice` は Notice、NoticeProps、UnreadCount を公開します。通常は status です。修正をすぐに促す場合のみ urgent を指定します。エラーを色だけで表さず、再試行と入力の保護を組み合わせてください。
- `ui/icons` の Icon、IconName、symbols で意味と Rounded の ID を対応付けます。Collection では symbols[name].id を参照します。busy と retry は refresh、success は check、warning は alert、move は grip、unread は bell、delete は trash です。copy、save、close、info、error は同名です。右下の斜線は操作端の形を示す専用の図形です。
- `ui/dialog` の Dialog、DialogProps、openDialog を使います。固有の id と title を渡し、openDialog(id) で開きます。背景を使う道具は第2引数を false にします。movable と resizable を独立に指定できます。履歴と同期するときは onDismiss で履歴を変更してからダイアログを閉じます。
- CSS はホストが収集します。密度を設定する要素の内側にすべての操作を置きます。ナビゲーションと Tree のスタイルには依存しません。

## 画面遷移

[公式サンプル](https://github.com/Takazudo/zfb-example-page-transition) を参照してください。ホストの ClientRouter は各文書に1つだけ置き、fallback を swap にします。永続化した Island 内で次のように登録します。

```ts
import { getScope } from "@takazudo/zfb/zudo-react";
import { installMotion } from "../../ui/motion";
getScope().onActivate(() =>
  installMotion({
    indicator: document.getElementById("route-status")!,
  }),
);
```

indicator は最初に hidden を付けた status 領域です。登録関数が返す解除処理を島の終了時に実行します。prepare と afterSwap は任意です。

共通部分が同じ場合だけ body の data-motion-shell に同じ版を指定します。版、言語、書字方向、body のクラス、タイトル以外の head が一致し、直下の main が静的なときだけ本文を交換します。共通部分を変更したら版を上げてください。その他はルーター標準の交換に任せます。
