# `sv-explore-approach` — 仕様確定前のアプローチ比較

共通の起動の仕方は `USAGE.md`。

## 引数 (`wf_specific`)

| キー | 型 | 必須 | 説明 |
|---|---|---|---|
| `goal` | string | ○ | ユーザの要望 (自然言語) |
| `constraints` | array | 任意 | 制約の配列 |
| `perspectives` | array | 任意 | 案作成の観点。デフォルト `['mvp', 'risk', 'scalability', 'user-experience']` (空配列もデフォルトに戻す。重複は args 構造不足。各要素はファイル名になる値 (`USAGE.md`「ファイル名になる値」)) |
| `background` | string | 任意 | 関連する既存実装・過去の判断 |

## 返り値

- `sv-explore-approach`: `proposalMdPaths: [{perspective, proposalMdPath, judgeMdPath, succeeded}]` (`succeeded: false` は提案の生成に失敗した観点。`judgeMdPath` は提案の生成か審査が失敗した観点では `null`)

## 判定

| wf | 判定の主キー | SV が見るべきフラグ |
|---|---|---|
| `sv-explore-approach` | 合否なし (3 軸スコア) | 提案担当の `precondition_failed`、提案担当の `constraints_unmet` と審査担当の `substantive` (後者 2 つは情報のみ) |
