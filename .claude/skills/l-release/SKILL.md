---
name: l-release
description: WebUI の公開候補の準備とオフライン検証
---
明示依頼時にリポジトリ直下の RELEASE.md を読む。編集前後に l-release-audit を行い、status と対象別の prepare / verify に従う。SHA、対象、版、manifest、archive digest、integrity、検査結果と HOLD 理由を報告する。
通常はリハーサルまで。直接公開、タグ操作、設定変更、手動配置、発行ジョブの再実行は禁止。
