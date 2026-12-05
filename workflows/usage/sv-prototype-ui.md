# `sv-prototype-ui` — HTML プロトタイプ制作

共通の起動の仕方は `USAGE.md`。

## 引数 (`wf_specific`)

| キー | 型 | 必須 | 説明 |
|---|---|---|---|
| `ui_requirements` | string | ○ | UI 要件 |
| `usage_scenarios` | array | 任意 | `[{ actor, goal, steps }]` |
| `existing_ui_references` | array | 任意 | 参考にすべき既存画面 |
| `constraints` | object | 任意 | `{ responsive, dark_mode, framework }` |
| `output_base_dir` | string | 任意 | プロトタイプ HTML 保存先 |

## 返り値

- `sv-prototype-ui`: `prototypeDir` と `reviewMdPaths: [...]`

## 判定

| wf | 判定の主キー | SV が見るべきフラグ |
|---|---|---|
| `sv-prototype-ui` | レビュー md の `pass` | レビュー担当の `upstream_precondition_failed` / `structural_rethink_required` / `revision_count_high` / `designer_stuck`、デザイン担当の `precondition_failed` |
