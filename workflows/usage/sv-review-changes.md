# `sv-review-changes` — 手元変更の単発コードレビュー

共通の起動の仕方は `USAGE.md`。レビュー系 wf なので、`USAGE.md`「セルフチェック証跡」も読む。起動の書き方は `USAGE.md`「起動例」。

## 引数 (`wf_specific`)

| キー | 型 | 必須 | 説明 |
|---|---|---|---|
| `change_scope` | object | ○ | `{ files: string[], commit_range: string }`。`files` は必須で空配列不可。`commit_range` は任意で、省略か `'uncommitted'` で作業ツリーの未 commit 変更 (未追跡の新規ファイルを含む)、それ以外は git の範囲指定。対象が git 管理外のときは `files` の全文をレビューする (`commit_range` は無視。変更の中身は `context` とセルフチェック証跡で伝える) |
| `selfcheck_path` | string | ○ | SV がレビュー前に実施したセルフチェックの証跡 md のパス (`USAGE.md`「セルフチェック証跡」) |
| `context` | string | 任意 | 変更の意図・背景。2 巡目以降は、前の巡の成果物の path と通過済みの範囲も書く。`sv-review-plan` を通していない計画に沿った変更では、そのことも書く (書かないと、計画レビューの証跡が無いことを指摘される) |
| `focus_areas` | array | 任意 | 重点観点の配列 |

## 判定

| wf | 判定の主キー | SV が見るべきフラグ |
|---|---|---|
| `sv-review-changes` | `pass` | `upstream_precondition_failed`、`change_size_too_large` (情報のみ。総合レビューの検討材料) |
