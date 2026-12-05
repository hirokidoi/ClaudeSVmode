# `sv-design` — 要件から設計 + レビュー + 修正ループ

共通の起動の仕方は `USAGE.md`。

## 引数 (`wf_specific`)

| キー | 型 | 必須 | 説明 |
|---|---|---|---|
| `requirements` | string | ○ | 確定済み要件 |
| `constraints` | array | 任意 | 制約の配列 |
| `investigation_result_path` | string | 任意 | 調査結果 md のパス |
| `scope` | object | 任意 | `{ target_paths, out_of_scope }` |
| `design_style_preference` | enum | 任意 | `'aggressive'` \| `'conservative'` (デフォルト後者) |

## 判定

| wf | 判定の主キー | SV が見るべきフラグ |
|---|---|---|
| `sv-design` | レビュー md の `pass` | `upstream_precondition_failed` / `structural_rethink_required` / `revision_count_high` / `designer_stuck`、設計担当の `contradiction_detected` / `design_precondition_failed` |
