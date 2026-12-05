# `sv-shape` — ふわっとした依頼をイチオシ 1 枚に磨く

共通の起動の仕方は `USAGE.md`。

困りごとの分解・作らない案の確認・複数方向の案・批判を経て、独立レビューを通したイチオシ 1 枚を返す。重いので、方向を誤ったときの損が大きいとき・ユーザが頼んだときに使う。ユーザ自身が案を並べて比べたいときは `sv-explore-approach`。

## 引数 (`wf_specific`)

| キー | 型 | 必須 | 説明 |
|---|---|---|---|
| `request` | string | ○ | ユーザの依頼 (原文に近い形) |
| `background` | string | 任意 | SV が聞き取った答え・背景・過去の判断 (md のパスを含めてよい) |
| `constraints` | array (string) | 任意 | 制約の配列 |
| `directions` | array (string) | 任意 | 案を作る方向。既定 (未指定・空配列) は `['minimal', 'root-cause', 'workflow']`。重複は args 構造不足。各要素はファイル名になる値 (`USAGE.md`「ファイル名になる値」) |
| `previous_attempts` | string | 任意 | 前に「違う」と言われたイチオシの md のパスと、ユーザの反応。次のイチオシを作るときに渡す |

- 既定の方向の意味: `minimal` は手数が最小の変更で手間の正体を消す、`root-cause` は手間が生まれる元を断つ、`workflow` は使う流れ (手順・画面・運用) を組み替える
- 方向の数に上限は無い。推奨は 2〜4
- 返り値に `checkpoint_stop` は無い (成果物は常にユーザに戻る)
- イチオシ md の `## 判定基準の仕分け` は、`usage/sv-acceptance.md`「受け入れ基準の書式」で書かれ、そのまま `sv-acceptance` に渡せる

## 返り値

- `sv-shape`: `outputPath` (イチオシ md。最終ラウンド)、`reviewMdPaths`、`analysisMdPath`、`directionMdPaths: [{direction, mdPath, succeeded}]`、`critiqueMdPath` (批判役が失敗した escalation では `null`)

## 判定

| wf | 判定の主キー | SV が見るべきフラグ |
|---|---|---|
| `sv-shape` | レビュー md の `pass` | レビュー担当の `upstream_precondition_failed` / `structural_rethink_required` / `revision_count_high` / `designer_stuck`、分析担当の `precondition_failed`、批判役の `no_viable_candidate`、仕上げ担当の `confident` (情報のみ。false なら比較用の案が付く) |
