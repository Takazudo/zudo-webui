import file from "@takazudo/zudo-icons/styles/rounded/icons/file-text";
import folder from "@takazudo/zudo-icons/styles/rounded/icons/folder";
import type { TreeNode } from "../../ui/tree";

export const products = {
  doc: [
    "zudo-doc-cloud",
    "音作りの手引きを編集し、保存を試す",
    "ページ",
    "本文",
    "tree",
    "https://github.com/zudolab/zudo-doc-cloud",
  ],
  team: [
    "zudo-team-posts",
    "スタジオの記事を読み、コメントを残す",
    "記事一覧",
    "記事",
    "notice",
    "https://github.com/Takazudo/zudo-team-posts",
  ],
  pattern: [
    "zudo-pgen",
    "図柄と色を選んで SVG を作る",
    "図柄",
    "作品",
    "button",
    "https://github.com/zudolab/zudo-pattern-gen",
  ],
  plan: [
    "zudo-website-planner",
    "楽器店のサイトマップをたどる",
    "ページ",
    "地図",
    "dialog",
    "https://github.com/Takazudo/zudo-website-planner",
  ],
} as const;
export type Product = keyof typeof products;

export const chapters = [
  [
    "イントロダクション",
    "ひとつの音を、波形から余韻まで順に組み立ててみましょう。",
  ],
  [
    "オシレーター",
    "音の源はくり返す振動です。波形を切り替えて響きの違いを聴きます。",
  ],
  ["フィルター", "高い音を少しずつ取り除くと、輪郭の柔らかい音になります。"],
  [
    "ADSR と音の輪郭",
    "鍵盤に触れてから指を離したあとまで、音の大きさは刻々と変わります。\n\nその変化を四つの区間に分けて、短い打音と、長く響く弦の音を作り分けましょう。\n\n## 四つの区間\n\n![ADSR](envelope.svg)\n\nAttack は音が立ち上がる時間、Decay は強い音が落ち着くまでの時間です。Sustain で音量を決め、Release で余韻を整えます。",
  ],
  [
    "LFO と変調",
    "低い周波数の波で音程を動かすと、ゆっくりした揺れが生まれます。",
  ],
  [
    "ベースを作る",
    "低い矩形波を使い、音の終わりを短く切ってリズムを際立たせます。",
  ],
  [
    "よくある質問",
    "音が小さいときは、出力の手前から順番に接続を点検しましょう。",
  ],
];
const sections = ["はじめに", "音作りの基本", "実践ガイド"];
export const documentsById = [
  ...chapters,
  ...sections.map((title, i) => [
    title,
    [
      "最初の音を出す前に、出力を小さくして鍵盤をつなぎます。",
      "波形を選び、音色を削り、時間による変化を加えます。",
      "ここまでに作った音を短いフレーズで試しましょう。",
    ][i],
  ]),
];
export const library: TreeNode[] = sections.map((label, i) => ({
  id: String(chapters.length + i),
  label,
  icon: folder,
  children: [[0], [1, 2, 3, 4], [5, 6]][i].map((n) => ({
    id: String(n),
    label: chapters[n][0],
    icon: file,
  })),
}));

export const posts = [
  [
    "60HP Studio ｜ 小さなケースの音作り",
    "機材ノート",
    "Sora",
    "12月26日",
    "限られた幅に何を並べるか。最初の一台は、片手で音の表情を変えられる楽器にしたいと思いました。",
    "まずは音の入口と出口だけをつなぎ、間に必要な機能を足していきます。",
    "音の通り道",
    "発振器からフィルターへ。音量を決める回路の直前で、明るさを調整します。低い音を一つ伸ばしながら、フィルターを少しずつ閉じてみてください。ざらついた響きが丸くなるところで手を止め、次に鍵盤を短く弾きます。同じ設定でも音の長さによって輪郭の感じ方が変わります。",
    "指が届く余白",
    "よく回すつまみを端に置くと、ケーブルを避けずに演奏できます。ところが、録音を始めてから右手で鍵盤を弾くと、左手が届きませんでした。そこでフィルターを左に寄せて、ケースの手前から奥へ順番にケーブルを通しました。最後に目を閉じて演奏し、指先だけで目的のつまみを見つけられるか確かめました。",
  ],
  [
    "書くときと読むときの余白",
    "デザイン",
    "Nao",
    "12月24日",
    "机の上に編集欄と見本を並べました。",
    "目が迷わないように行の長さをそろえます。",
    "編集欄",
    "短い行で改行位置を確認します。",
    "見本",
    "見出しの前にゆとりをつくります。",
  ],
  [
    "音の記録を残す",
    "制作日誌",
    "Ren",
    "12月21日",
    "同じフレーズを二つの場所で録りました。",
    "窓からの距離で余韻が変わります。",
    "収録前",
    "机とマイクの位置を書き留めます。",
    "収録後",
    "印象が新しいうちに短い言葉で残します。",
  ],
];

// Physical diagram units. The six leaves occupy evenly spaced lanes.
const sitemap: [string, string, number][] = [
  ["トップページ", "/", -1],
  ["製品一覧", "/products/", 0],
  ["読みもの", "/journal/", 0],
  ["サポート", "/support/", 0],
  ["モジュール", "/products/modules/", 1],
  ["アクセサリー", "/products/accessories/", 1],
  ["制作ノート", "/journal/notes/", 2],
  ["インタビュー", "/journal/interviews/", 2],
  ["よくある質問", "/support/faq/", 3],
  ["お問い合わせ", "/support/contact/", 3],
];
export const pages = sitemap.map(([label, path, parent], i) => ({
  label,
  path,
  parent,
  id: String(i),
  x: 24 + (i === 0 ? 0 : i < 4 ? 238 : 476),
  y: 52 + 89 * (i === 0 ? 2.5 : i < 4 ? 2 * i - 1.5 : i - 4),
}));
export function siteTree(prefix: string, parent = -1): TreeNode[] {
  return pages
    .filter((p) => p.parent === parent)
    .map((p) => ({
      id: p.id,
      label: p.label,
      href: "#" + prefix + "/" + p.id,
      icon: file,
      children: siteTree(prefix, Number(p.id)),
    }));
}
