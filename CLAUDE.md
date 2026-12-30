# Zudo WebUI

通常の変更は develop に向ける。リリースの準備・監査・中断調査では [RELEASE.md](RELEASE.md) を読む。
明示依頼時の入口は l-release、互換の l-make-release、読取専用の l-release-audit と l-release-recover。
通常はリハーサルまで。直接公開、タグ操作、設定変更、手動配置、発行ジョブの再実行は行わない。
