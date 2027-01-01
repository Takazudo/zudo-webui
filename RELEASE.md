# WebUI の公開

公開者は GitHub Actions の `publish-webui.yml` に限る。通常の依頼はオフラインのリハーサルまで。ローカル手順から公開、タグや Release の操作、再実行、dispatch、設定変更、サイトの配置をしない。トークンを求めない。初期移行の PR は公開対象外。実パッケージの統合と保護設定確認が済むまでは HOLD。

## 入口と担当

- Codex / Claude / Grok の `l-release` は準備と照合、`l-make-release` は同じ引数の互換入口。`l-release-audit` は読取監査、`l-release-recover` は中断調査。この文書を正とする。
- 機能とパッケージ修正は develop 宛て。統合担当がロック、生成、pack と独立導入を検証する。公開担当は対象、版、変更点、テスト、未確認事項を記録し、明示された範囲でのみ作業枝と PR を作る。独立レビューと必須 CI を現行 head で取り直す。ブランチが進んだら差分と検査を更新する。
- 管理担当だけが公式 UI で外部設定を確認する。最終判断と通常マージは owner の Takazudo が行う。承認待ち・権限不明・矛盾は HOLD。リリース中は main を凍結する。サイトの既存運用は [DEPLOY.md](DEPLOY.md) のまま。

## 監査と経路

1. 編集前、編集後、最終 head で、実際の base と前回公開済みの各アーカイブを比較する。コミット、差分の行、export、型、CSS、トークン、アイコン、CLI、雛形、依存、移行手順、README、日英ノート、例とテストを照合。対象ごとに公開または見送りの理由、欠けた証拠、未承認の変更を報告する。監査中は生成、導入、投稿、編集をしない。
2. 受入済み develop の完全 SHA を固定して main へ通常マージで昇格する。新しい notes や manifest は含めない。サイトだけ、通常更新、昇格だけなら公開しない。衝突したら進行中の変更を保全し、develop 側で修正して再審査する。
3. main 成功後に対象ごとに最新 main から別々に作業枝を作る。先に `@takazudo/zudo-webui`（slug `zudo-webui`、`packages/webui`）、その npm 公開・検証・確定後に `@takazudo/create-zudo-webui`（slug `create-zudo-webui`、`packages/create-zudo-webui`）。初回の候補は各 0.1.0。既存 manifest は永久に変更しない。
4. 全対象の確認後、main から develop へ履歴を残す同期 PR を作る。develop の後続変更を残し、衝突時は同期専用枝で解決して差分を再審査する。両先端が取り込まれ、CI 成功と公開・本番の非起動を確認する。

## 準備と再現

Linux の既存 mise 設定（Node 26.15.0、pnpm 12.29.0）と frozen lock を使う。公式 Node 同梱 npm は 11.21.3。追加ツール不要。最初に `git status --short`、ブランチ、worktree、実際の main、重複 PR と以下を確認する。

```sh
node tools/release/status.mjs
node --test tests/release/*.test.mjs
pnpm check
pnpm test
pnpm build
pnpm check:links
```

status はローカルの履歴を示す。外部の成功は別途確認する。パッケージが未統合の間は fixture のみ。初回移行後、統合担当が実パッケージの pack 検査を Host checks に加え、両方の実物で再照合する。

1. `notes/<slug>/<version>.md` を UTF-8 / LF で作る。先頭に `## English`、次に `## 日本語` を置き、両方に実際の変更・導入・影響を書く。この新規ファイルだけをコミットする。親は確定した main。版は先頭ゼロのない安定版 X.Y.Z で、既存の同一成果物の全版より大きくする。
2. クリーンな状態で以下の prepare を実行する。生成された `contract/releases/<slug>/<version>.json` だけを追加コミットし、verify を実行する。実行例は最初の UI 候補。

```sh
node tools/release/rehearse.mjs --package zudo-webui --prepare 0.1.0
# 生成された manifest の内容を確認し、そのファイルだけをコミットする
node tools/release/rehearse.mjs --package zudo-webui --verify 0.1.0
```

3. 2 ファイル追加だけの main 宛て PR を作り、レビュー側も同じ verify を実行する。記録するのは head、source（元の main）、manifest とノートの SHA-256、対象、版、previous（最初は null）、依存、候補、配布物の SHA-256・SHA-512 integrity・ファイル数・圧縮前後のサイズ。main が進んだら新しい base で作り直す。squash / rebase は使わない。

ソースの各 package.json は正しい公開名、repository.type が git、repository.url が `git+https://github.com/Takazudo/zudo-webui.git`、repository.directory が上記の相対パス。依存は npm の数値範囲で記し、CLI が UI に依存するときは公開した UI 版に固定する。CLI の manifest は UI の版と integrity も固定する。workspace や file 参照、publishConfig、循環、同梱依存を持ち込まない。必要な package.json やビルド変更は先に develop と昇格で済ませる。

完全履歴から source を二度別々に展開し、統合後の `scripts/build-packages.mjs` がある場合は frozen install 後に実行する。展開先で scripts を除き、候補用 0.0.0 と正式版を個別に npm pack する。版だけの再利用は禁止。2 回の結果と manifest が一致しなければ止める。実際の package ディレクトリ・ビルド出力・依存・CLI の導入動作は統合後の受入条件。

## 管理担当の確認

- [npm Trusted Publisher](https://docs.npmjs.com/trusted-publishers/) を **名前ごとに** Takazudo / zudo-webui / `publish-webui.yml`、environment なし、直接 publish 許可、独立した dist-tag 管理権限なしで確認する。GitHub-hosted runner、Node 22.14.0 以上、npm 11.5.1 以上が必要。新規設定の初回成功期限は 2 日。保存時点で成功とは扱わない。登録が必要な場合に限り管理担当が名前ごとに予約状況を確認する。提出済みの 0.0.0-stage の承認・再申請は行わない。安定版の事前登録、手動公開、長期トークンは禁止。
- main の保護と実際の必須 checks（verify を含む）、develop の保護、公開元の変更権限を確認。タグ規則はリポジトリの active ruleset で `refs/tags/zudo-webui-v*`、`refs/tags/create-zudo-webui-v*`、`refs/tags/zudo-webui-attempt/**/*` を対象に update / deletion を制限し、creation 制限・除外・bypass なし。
- 各段階で main の先端 SHA と保護を再読する。`branches/main` の classic 設定だけでは ruleset を判定できない。`rules/branches/main` の全適用規則を確認し、対象リポジトリの branch ruleset の ID・更新時刻・main/develop への適用・有効な規則との一致、通常マージ可能な PR 必須（承認数 0）、削除・非 fast-forward 禁止、GitHub Actions の verify 必須を確認する。classic が無効かつ空でもこの検査は省略しない。有効な classic の checks（app_id）と ruleset の checks（integration_id）は GitHub Actions に限定し、同じ発行元の同名チェックをまとめた和集合を `checks` と完全照合する。名前だけの classic 情報、取得漏れ、重複矛盾、時刻ずれ、未知の規則は HOLD。独立した Host checks の成功も別に必要。
- branch ruleset の ID をタグ設定に流用しない。読取権限では bypass が見えない場合がある。管理担当が確認した規則の数値 `id`、原文の UTC `updated_at`、main の必須コンテキスト名配列 `checks` を持つ JSON オブジェクトを **別のレビュー PR** で `tools/release/policy.json` として固定する。未確認値、仮の値、自動更新は禁止。欠落や差異は公開を停止する。

## 公開と事後監査

main push だけを直列に処理する。初回の同一リポジトリ、完全 SHA、現在の main と実マージ、owner、PR と対象パス、規則、レジストリを再検査する。公開候補がなければ gate で終了する。独立した Host checks は発行を待たない。

|段階|検査と権限|
|---|---|
|gate|読取。通常更新は HOLD。不正なリリース差分は失敗。|
|evidence|読取。同一 SHA の Host checks 初回成功を最大 70 回・35 分待つ。開始差 2 分以内、90 分未満。run、verify、site-1.tar の ID と digest を固定する。|
|prepare|読取。再現した npm 用 release.tgz を専用 artifact として渡す。サイト tar は配布しない。|
|claim|contents write。新規の `refs/tags/zudo-webui-attempt/<slug>/<version>`、`refs/tags/<slug>-v<version>`、draft の順に作成する。既存物は拒否。|
|submit|contents read と id-token write。証跡、タグ、draft 作成時の照合結果と同一の tarball を確認し OIDC だけで直接一度公開する。|
|verify|読取。npm の版、latest、integrity、公開 bytes、署名、発行者、workflow、main push、SHA、run とクリーン導入を確認する。反映待ちは最大 40 回。|
|finalize|contents write。公開証明を再取得し、同じ ID・内容・更新日時の元 draft だけを正式化する。|

PR、merge SHA、両 run と attempt、artifact ID と digest、タグ object、draft ID、公開 URL、integrity、provenance、導入結果、サイトの結果、同期先 SHA を記録する。公開できる情報だけを共有する。

## 中断調査と再開

`l-release-recover` で PR / run / 版から上記記録を復元する。確定・不明・失敗を分けて owner に戻す。応答喪失や 404 は未公開の証明にならない。独立した再読後も不明なら HOLD。**発行ジョブの再実行、再送、タグの移動・削除、draft の手動編集は禁止。**

- claim 前の失敗は原因を直して再監査。マージ済み manifest は変更しない。元のマージだけに限定した復旧が必要なら別途設計と承認を受ける。後続 push による自動再開はない。
- marker 作成後はその版を消費済みとして扱う。タグや draft の一部だけがある場合も保全し、欠けた履歴を飛ばさない。未公開版が鎖に残れば後続版も止まる。個別の復旧レビューを先に行う。
- submit の結果不明、または npm 受理後の verify 失敗では再送しない。レジストリから同じ bytes と署名を再検査し、不一致はインシデントとして停止する。検証だけ、または元 draft の確定だけが残る場合はその操作に限定した復旧を別途審査する。
- UI だけ成功したら UI の再公開は不要。CLI 側の状態だけを調べる。サイトや同期だけの失敗も公開から切り離し、明示承認を得て該当作業だけを再開する。

### UI 0.1.0 の既存 draft に限る復旧（#31、#34）

公開元は `4f942b4fd72511eb4a37265922666dc5d9d18ba5`。発行 run 53009073685 の初回で submit と verify が成功し、finalize だけが attestation 取得時の 404 で停止した。この版は消費済み。対象は元の draft 505657089 のみ。CLI は進めない。

**実行・有効化は HOLD。** GitHub が返した弱い ETag は [If-Match の強い比較](https://www.rfc-editor.org/rfc/rfc9110.html#section-13.1.1) に使えない。強い ETag が二度一致しても、[Release 更新 API](https://docs.github.com/en/rest/releases/releases#update-a-release) が更新時に一致を保証する根拠は未確認。最後の読取後に別の編集が入る可能性がある。書込で機能を試さない。

この変更は develop でのソース審査用。`tools/release/recover-ui-010.yml` を有効化しない。復旧スクリプトは起動時に停止し、GitHub への書込処理を持たない。承認入力・環境変数・応答ヘッダーで停止を解除できない。公式に保証された条件付き更新が確認された場合も、新しい実装の独立審査と owner の承認が必要。

#### 全編集者による凍結案（未承認・未実装）

1. owner は原子的な更新保証を待つか、残る競合リスクを受け入れて以下の案を別途審査するか判断する。明示判断がない場合は HOLD。案の審査開始は実行許可を含まない。
2. 対象を draft 505657089 の確定一回に限定する。owner が開始時刻、期限、唯一の実行者と対象 SHA を指定。owner、管理者、書込可能な個人・チーム、GitHub Apps、bot、Actions、外部 CI、予約済み・待機中・進行中の処理と各認証経路を列挙する。全員の停止確認と自動処理の静止確認を記録し、main、保護規則、両タグ、Release 本体・添付、npm の版と dist-tag の変更を凍結する。既存権限で確認できない経路、一件でも未確認の編集者、期限切れがあれば中止する。権限・設定は変更しない。
3. A・R の別レビューと対象 head の CI を経て、元の初回 run、両 SHA、保護、タグ、draft の ID・node・作成者・本文・更新時刻・添付なし、npm の署名・tar・SLSA・導入を再照合する。凍結は未申告の並行編集や最終読取後の競合、応答喪失を防げない。この残余リスク、対象、期限、単回の処理を owner が実行時に別途明示承認しない限り進めない。既存の手編集禁止は維持する。
4. 凍結中に A が ID とタグの両方から読み、公開日時、内容、添付、参照先、監査記録と npm の不変性を突き合わせる。応答喪失、未反映、矛盾、期限超過では成否を推定せず証跡を保全し、未確定のまま owner に戻す。再送・再実行・再 dispatch はしない。凍結解除は照合後に owner が明示判断する。CLI は別の承認まで保留する。
