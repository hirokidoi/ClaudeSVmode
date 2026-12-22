# `sv-comprehensive-review` — 変更セット全体の多観点レビュー

共通の起動の仕方は `USAGE.md`。レビュー系 wf なので、`USAGE.md`「セルフチェック証跡」も読む。

## 引数 (`wf_specific`)

| キー | 型 | 必須 | 説明 |
|---|---|---|---|
| `change_scope` | object | ○ | `{ files, commit_range }`。`files` (配列) は必須で空配列不可。`commit_range` は任意で、省略か `'uncommitted'` で作業ツリーの未 commit 変更 (未追跡の新規ファイルを含む)、それ以外は git の範囲指定。対象が git 管理外のときは `files` の全文をレビューする (`commit_range` は無視。変更の中身はセルフチェック証跡と `spec_paths` で伝える) |
| `selfcheck_path` | string | ○ | SV がレビュー前に実施したセルフチェックの証跡 md のパス (`USAGE.md`「セルフチェック証跡」) |
| `spec_paths` | array | 任意 | 仕様書のパス配列 |
| `documentation_paths` | array | 任意 | ドキュメントのパス配列 |
| `test_paths` | array | 任意 | 関連テストのパス配列 |
| `review_lenses` | array | 任意 | デフォルト `['correctness', 'docs', 'policy']` (空配列もデフォルトに戻す。許容値外・重複は args 構造不足。`consistency` / `spec-coverage` / `spec-existence` / `security` も指定でき、それぞれ独立した観点としてレビューする。`'wall_clock'` ではチェック観点を既定 3 観点 (`correctness` / `docs` / `policy`) で分担するので、この 3 つのどれかを外すと、その観点が担うチェックも外れる) |
| `optimize_for` | enum | 任意 | `'tokens'` (default: 単一 agent が全観点を 1 パス) \| `'wall_clock'` (観点ごとに並列 agent) |

- 失敗の代償が大きい変更 (認証・課金・データ移行など) は `optimize_for: 'wall_clock'` を指定し、必要なら既定 3 観点に `security` を足す
- 観点を外したら、その観点は SV が自分で確かめる

## 返り値

- `sv-comprehensive-review`: 既定 (`optimize_for: 'tokens'`) は単一 agent が全観点を 1 md にまとめ `outputPath` で返す。`optimize_for: 'wall_clock'` のときは観点ごとの md を `lensMdPaths: [{lens, mdPath, succeeded}]` で返す (`succeeded: false` はレビュー担当が失敗した観点で、md が無いか不完全。失敗した観点は summary にも出る)

## 判定

| wf | 判定の主キー | SV が見るべきフラグ |
|---|---|---|
| `sv-comprehensive-review` | 既定は `overall_pass`、`optimize_for: 'wall_clock'` は観点ごとの `pass` | 全体で 1 つ (`optimize_for: 'wall_clock'` は観点ごと) の `upstream_precondition_failed` |
