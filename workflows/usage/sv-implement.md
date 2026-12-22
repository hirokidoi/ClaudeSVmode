# `sv-implement` — 依存順のバッチ単位で並列実装 + テスト + commit (レビューは後段の sv-comprehensive-review)

共通の起動の仕方は `USAGE.md`。

## 引数 (`wf_specific`)

| キー | 型 | 必須 | 説明 |
|---|---|---|---|
| `design_path` | string | ○ | 設計書 md のパス |
| `components` | array | ○ | `[{ name, files, description, dependencies }]` (name・description は必須、name は重複不可でファイル名になる値 (`USAGE.md`「ファイル名になる値」)、dependencies は他要素の name のみ。files は省略可で、実装担当は設計書から、commit 担当は実装 md から対象を特定する) |
| `run_tests_after` | boolean | 任意 | テスト実行するか |
| `test_commands` | array | 任意 | `run_tests_after=true` のとき必須 (空は args 構造不足)。検証の手順の配列。要素は文字列か `{ command, kind, cwd }`。文字列は `kind: 'test'` と同じ。`kind` は `build` / `test` / `launch` (省略時 `test`)、`cwd` は実行場所の絶対パス (省略時は `project_root`)。組み立て方は下の「検証コマンドの組み立て」 |
| `test_timing` | enum | 任意 | `'post-pipeline'` (default) \| `'per-component'` |
| `commit_strategy` | enum | 任意 | `'per-component'` \| `'all-at-once'` \| `'none'` (default) |
| `mode` | enum | 任意 | `'normal'` (既定) \| `'prototype'` (捨てる前提の試作。テストと commit を持たない) |
| `prototype_options` | object | `mode: 'prototype'` のとき必須 | `{ questions, placement, work_root }`。`mode` が `'prototype'` でないときに渡すと args 構造不足。`null` は渡していないものとして扱う |

- `components` は粗く切る。目安は 2〜3 個以下で、4 個以上は依存関係の設計を疑う
- 互いの決定に依存する部分は 1 つの component にまとめ、1 人の実装担当に任せる。分けるのは、相手の実装を知らなくても作れる部分だけにする。分けられなければ 1 個でよい
- 品質担保は components ごとのレビューではなく、実装完了後の `sv-comprehensive-review` に一本化する

## 試作モード

- `prototype_options` の中身
  - `questions` (array、必須): 試作で確かめたい問い
  - `placement` (enum、必須): 置き場の種類 `'worktree'` \| `'directory'` \| `'in_place'`
  - `work_root` (string、必須): 試作を作る場所の絶対パス。SV が起動前に用意する
- 試作モードで受け付けない引数 (渡すと args 構造不足): `run_tests_after: true`・空でない `test_commands`・`test_timing`・`'none'` 以外の `commit_strategy`
- 置き場の種類

  | 種類 | 既定になる場面 | 中身 |
  |---|---|---|
  | `worktree` | git 管理下の既定 | 現在の HEAD から作業ブランチを切った worktree を run ディレクトリの下に作る |
  | `directory` | git 管理外の既定。worktree が向かない場面 (大きな生成物の再ビルドを避けたい・単体で作れる試作) | 作業ディレクトリの下のフォルダ。必要な部分を SV が写すか、単体で作る |
  | `in_place` | 既定にならない。ユーザが明示したときだけ | 今のリポジトリの作業ツリー (`work_root` = `project_root`) |

- `work_root` と `project_root` の検査 (末尾の `/` は除いて比べる): `in_place` は `project_root` が `work_root` と一致していること、それ以外は一致していないこと。隔離のつもりで本番の作業ツリーを渡す取り違えを防ぐ
- 置き場の用意 (コピーして使う。`project_root` で実行し、`-C` は付けない。付けると許可ルール `Bash(git worktree *)` に一致しない):

  ```sh
  git worktree add -b <作業ブランチ名> <tmp_base_dir>/wf-sv-implement/<run_id>/worktree HEAD
  ```

  片付け (ユーザの承諾の後)。worktree は run ディレクトリの下にあるので、run の片付けより前に `git worktree remove` を通す:

  ```sh
  git worktree remove <worktree のパス>
  git branch -D <作業ブランチ名>
  ```

- 非自明な点
  - worktree は HEAD から作るので、作業ツリーの未 commit の変更は入らない (要るなら SV がユーザに確かめる)
  - ビルドの生成物や依存の取得も持たないので、初回のビルドに時間がかかる。重いときは `directory` を選べる
  - `tmp_base_dir` がプロジェクトの `tmp/` なら、worktree はプロジェクトの中の git 管理外の場所に置かれる
  - `directory` は SV が作業ディレクトリの下にフォルダを作り、要る部分を写すか単体で作る
  - git 管理外のプロジェクトで `in_place` を選ぶと、試作の変更を取り消す手段が無い。ユーザが明示したときも、そのことを伝えてから進める
- 返り値のキーは通常と同じ。各 `implMdPath` の md に、確かめたい問いへの対応と触り方がある。`postPipelineTestMdPath` と `commitMdPath` は null で、success の summary と `implemented` の `checkpoint_stop` の summary は、どちらも「試作完了」から始まる

## 検証コマンドの組み立て

- 渡すスタックの `verification.md` の「検証コマンド」節から選ぶ
- テストの範囲: プロジェクトの規約に従う。規約が無ければ、`test_timing: 'per-component'` では変更に届くテスト、`post-pipeline` (完了前の確認) では全件
- `test_commands` は全コンポーネントで共通の 1 組になる。`per-component` では、どのコンポーネントの変更にも届く範囲を渡す。同じバッチのテストは並列に走るので、出力先を取り合う `build` と、同じアプリを起動する `launch` は `post-pipeline` で使う
- ビルドを先に、起動確認を最後に並べる。ビルドが失敗すると後続は実行されない
- 起動確認のコマンドは自分で終わる形にする。起動 → 状態の確認 → 起動したプロセスの停止までを 1 つのコマンドで完結させ、起動したものを残さない。終わらない・プロセスが残る手順は、テスト担当が失敗として報告する
- 実行場所は、可能ならコマンド側のオプション (`--package-path`、`-C` など) で指定する。`cwd` はそれができないときに使う (`cd` を含む形での実行になり、許可の確認が出ることがある)
- 人の目が要る確認 (画面の見た目・許可ダイアログ・音) は入れない。SV が実機確認としてユーザに頼む

## 返り値

- `sv-implement`: `componentOutputs: [{name, succeeded, implMdPath, perComponentTestMdPath, error}]` と `postPipelineTestMdPath`、`commitMdPath` (commit_strategy='none'、または commit 担当が null を返したときは null)。コンポーネントの失敗・テスト失敗・テスト未実施・commit 失敗の escalation でも `componentOutputs` を返す。`design_mismatch` のコンポーネントは `implMdPath` の md に乖離の理由がある。試作モードでは `postPipelineTestMdPath` と `commitMdPath` は null で、触り方は各 `implMdPath` の md にある

## 判定

| wf | 判定の主キー | SV が見るべきフラグ |
|---|---|---|
| `sv-implement` | テスト担当の `pass` (試作モードはテスト担当を持たない) | 実装担当の `design_mismatch` |

## よくある間違い

- **`test_commands` に人の目が要る確認を入れる** → テスト担当には確かめられない。SV が実機確認としてユーザに頼む
- **試作モードにテスト・commit の引数を渡す** (`run_tests_after: true`・空でない `test_commands`・`test_timing`・`'none'` 以外の `commit_strategy`) → `args 構造不足`
