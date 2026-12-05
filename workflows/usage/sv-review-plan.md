# `sv-review-plan` — SV 自作計画の独立レビュー

共通の起動の仕方は `USAGE.md`。レビュー系 wf なので、`USAGE.md`「セルフチェック証跡」も読む。

## 引数 (`wf_specific`)

| キー | 型 | 必須 | 説明 |
|---|---|---|---|
| `plan_path` | string | ○ | SV 起草の計画・設計 md パス |
| `plan_type` | enum | ○ | `'design'` \| `'implementation-plan'` \| `'refactor-plan'` |
| `selfcheck_path` | string | ○ | SV がレビュー前に実施したセルフチェックの証跡 md のパス (`USAGE.md`「セルフチェック証跡」) |
| `context` | object | 任意 | 対話で合意した要件・制約 |
| `prev_plan_path` | string | 任意 | 前バージョン計画 md のパス。指定時は diff モードで起動。前回のレビュー結果は「このパスと同じディレクトリの `plan-review.md`」として探すため、前回の sv-review-plan のスナップショット以外を渡すと前回結果が見つからずフル監査になる。通常は `prev_run_id` を使う |
| `prev_run_id` | string | 任意 | 前回 sv-review-plan 実行の run_id (ファイル名になる値 (`USAGE.md`「ファイル名になる値」))。指定時は前回スナップショットを `prev_plan_path` として自動採用 (`prev_plan_path` 明示指定があればそちらを優先) |

## 判定

| wf | 判定の主キー | SV が見るべきフラグ |
|---|---|---|
| `sv-review-plan` | `verdict` (`NG` / `conditional-pass` は不合格、`pass` が合格) | `upstream_precondition_failed` / `plan_path_unreadable` / `plan_type_mismatch` |
