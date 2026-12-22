# SV wf 起動ガイド

SV が wf を Workflow ツールで起動するときに参照するドキュメント。本書はどの wf でも要る部分を持つ。wf ごとの引数・返り値・判定は `usage/<wf名>.md` (例: `usage/sv-implement.md`)、連絡帳は `usage/mailbox.md` にある。読むタイミングは `sv-mode.md`「実施上の原則」。

---

## 起動契約

```
Workflow({
  name: 'sv-<wf-name>',
  args: { tmp_base_dir: '...', run_id: '...', ..., wf_specific: { ... } }
})
```

- **wf 名は常に `sv-` 付き**。本書と `sv-mode.md` の一覧にある名前をそのまま `name` に渡す

- **`args` は JSON オブジェクトをそのまま渡す**
  - 文字列にしない。`JSON.stringify()` した文字列や、外側を引用符で包んだ JSON は、エスケープの組み立て誤りで壊れやすい (wf 側は文字列でも解釈を試みるが、壊れた文字列は救えない)
  - 自然言語のタスク説明だけを渡すのは NG
  - 長い指示や、改行・引用符・コード片を多く含む文章は `args` に直接入れず、作業ディレクトリ (`sv-mode.md`「対話の基本」) の md に書いてそのパスを渡す。文字列型の引数 (`sv-review-changes` の `context` など) ならその値として、オブジェクト型の引数 (`sv-review-plan` の `context` など) ならそのキーの 1 つとして渡す
- **`name`** で登録済み wf を起動できる。wf.js を編集した直後で反映されない場合は `scriptPath: '<ホームの絶対パス>/.claude/workflows/sv-<wf-name>.js'` で絶対パス指定に切替可 (`~` は展開されない)

---

## status の種類

- `success`: 成果物の path を返して完了
- `escalation`: 続行できず、`escalation` に判断書 (理由・選択肢・推奨) を返す
- `checkpoint_stop`: `checkpoint_declarations` の宣言どおり成果物を返して停止。`checkpoint: {name, reason}` が付く。成果物の path キーは `success` と同じ
- `rejected`: セルフチェック証跡の不備でレビューを実施しなかった (レビュー系 3 wf のみ)。`rejection.reason` に理由

---

## 返り値の path 参照方針

- 各 wf は集約 md を作らず、各エージェントが書いた md への path を返す。SV は返り値中の path 群を Read して総括する
- 単一 md を返す wf は `outputPath` を返す (`sv-design` / `sv-review-changes` / `sv-review-plan` / `sv-comprehensive-review` (既定のとき) / `sv-discuss` (まとめ役の判断メモ) / `sv-shape` (イチオシ md) / `sv-acceptance` (確認 md))
- 複数 md を返す wf は wf 固有キーで path 配列を返す。キーは `usage/<wf名>.md` の「返り値」
- 担当エージェントの起動後の escalation では、その時点で存在する成果物の path キー (`outputPath` / `reviewMdPaths` / `prototypeDir` / `lensMdPaths` / `componentOutputs` 等) と `runDir` が返る。args 検証とセルフチェック確認の escalation は成果物が無いため返さない
- SV はコンテキスト保護のため、必要な path だけを Read する (全部一気に読むと context を圧迫)

---

## 判定の読み方

レビュー系の判定は共通の重大度で表す。`blocker` (ブロッカー: リリース不可) / `must_fix` (要修正: 品質上問題あり) / `suggestion` (提案: 改善余地)。`blocker` か `must_fix` が 1 件でもあれば不合格、`suggestion` だけなら合格。前提不成立・構造見直し・行き詰まりのフラグ (`upstream_precondition_failed` / `structural_rethink_required` / `designer_stuck`) が立っていれば不合格。不合格の指摘は修正指示として、提案は追加所見として md に出る。

wf ごとの判定の主キーと、SV が見るべきフラグは `usage/<wf名>.md` の「判定」にある。

判定 JSON の詳細は各 wf の成果物 md と `design-docs/` の各設計書 §3 を正とする。

---

## 共通 args (全 wf)

| キー | 型 | 必須 | 説明 |
|---|---|---|---|
| `tmp_base_dir` | string | ○ | 作業ディレクトリ。決め方は sv-mode.md「対話の基本」の作業ファイル |
| `run_id` | string | ○ | SV 採番。形式例: `YYYYMMDD-HHMMSS-<6char>`。`date +%Y%m%d-%H%M%S` の結果に、SV が英数字 6 文字を付ける。ファイル名に使える文字だけ (後述「ファイル名になる値」) |
| `project_memory_path` | string | 任意 | プロジェクトの規約・memory 類を置いたディレクトリ (Claude Code の auto memory を使っていればそのディレクトリ)。ディレクトリがあれば毎回渡す (レビューの policy 観点が過去の指摘を読めるようにする)。Claude Code の auto memory は、設定ディレクトリの `projects/` の下にある。フォルダ名はディレクトリの実パスの英数字以外を `-` に置き換えた名前で、その中の `memory/` を渡す。対象のプロジェクトのフォルダが無ければ、セッションを起動したディレクトリのフォルダを渡す。省略時は policy 観点を CLAUDE.md・プロジェクト規約だけで判定する |
| `project_root` | string | 任意 | プロジェクトルート絶対パス。コード diff を見るレビュー系 wf では git コマンドの実行場所、`sv-implement` の検証手順の既定の実行場所 (省略時は作業ディレクトリ) |
| `stacks` | array | 任意 | プロジェクトの技術スタック (`~/.claude/stacks/` のディレクトリ名の配列。各要素はファイル名になる値 (後述)、重複は `args 構造不足`)。指定すると、ロール定義を読む各担当がスタックのパックも読む。決め方は後述「`stacks` の決め方」。省略時はロール定義だけで進む |
| `checkpoint_declarations` | array | 任意 | ユーザ宣言のフェーズ停止点 (例: `['designed', 'implemented']`)。受け付ける名前と止まる wf は下表。他の wf にも同じ配列を渡してよく、該当しない wf は止まらない。表に無い名前は `args 構造不足` |
| `complexity_profile` | enum | 任意 | `'light'` \| `'standard'` \| `'deep'` (後述「モデルの指定」) |
| `model_overrides` | object | 任意 | 役割別モデル上書き (例: `{reviewer: 'opus'}`)。役割キーは後述「モデルの指定」 |
| `wf_specific` | object | ○ | wf 固有引数 (`usage/<wf名>.md`) |

`run_id` は SV が起動前に Bash で採番する。Workflow スクリプト内では `Date.now()` / `Math.random()` が使用不可のため、外から注入する必要がある。

### `checkpoint_declarations` の名前

| 名前 | 止まる wf |
|---|---|
| `investigated` | `sv-investigate` |
| `ui_prototyped` | `sv-prototype-ui` |
| `designed` | `sv-design` |
| `implemented` | `sv-implement` |

### `stacks` の決め方

- 材料: `~/.claude/stacks/*/index.md` を Glob か Read で列挙し、各パックの「当てはまるプロジェクト」と対象プロジェクトのファイルを突き合わせる。どのスタックがあるかの一覧は本書に持たない
- 複数が当てはまるとき: この作業が触る部分に当てはまるものをすべて渡す。リポジトリの一部だけを触るなら、その部分のスタックに絞る
- 迷うとき: 自律進行シグナルの「🟡」の 1 点として、推奨付きで聞く
- 当てはまるパックが無いとき: `stacks` を渡さない。シグナルでは「該当パックなし」と示す
- ユーザへの示し方: 「🟢」の中に「wf に伝える技術スタック (判断の目印)」を 1 行で入れる
- 同じ案件の中では、全 wf に同じ `stacks` を渡す
- 配置されていない名前を渡しても wf は止まらない。担当は成果物に「スタックパック未配置」と書いて続けるだけで、知識は届かない

### モデルの指定

- `complexity_profile`: `standard` (省略時) は役割ごとの既定と `model_overrides` を使う。`light` は全役割を `sonnet` にし、`deep` は全役割をセッションのモデルにする。どちらも `model_overrides` を無視する
- `model_overrides`: 役割キーとモデルの別名 (`sonnet` 等) またはフルのモデル ID。`null` はセッションのモデル。表に無いキーは `args 構造不足`
- 役割定義ファイルと役割キーは対応しない (例: 網羅性チェックは `reviewer.md` を読むが `critique` で制御する。テスト担当は `verifier.md` を読むが `test_runner` で制御する。`sv-acceptance` の確認担当も `verifier.md` を読むが `test_runner` で制御する)

| 役割キー | 既定 | 制御する担当 |
|---|---|---|
| `investigator` | `sonnet` | `sv-investigate` の調査担当 (深掘りを含む) |
| `critique` | セッションのモデル | `sv-investigate` の網羅性チェック |
| `designer` | セッションのモデル | `sv-design` の設計担当、`sv-explore-approach` の提案担当、`sv-discuss` の論者、`sv-shape` の分析担当・案出し担当・仕上げ担当 |
| `judge` | セッションのモデル | `sv-explore-approach` の審査担当、`sv-discuss` のまとめ役と書記、`sv-shape` の批判役 |
| `reviewer` | セッションのモデル | `sv-design` / `sv-shape` / `sv-review-plan` / `sv-review-changes` / `sv-comprehensive-review` のレビュー担当 |
| `ui_designer` | セッションのモデル | `sv-prototype-ui` のデザイン担当 |
| `ui_reviewer` | セッションのモデル | `sv-prototype-ui` のレビュー担当 |
| `implementer` | `sonnet` | `sv-implement` の実装担当 |
| `test_runner` | `sonnet` | `sv-implement` のテスト担当、`sv-acceptance` の確認担当 |
| `committer` | `sonnet` | `sv-implement` の commit 担当 |
| `selfcheck_gate` | `sonnet` | レビュー系 3 wf のセルフチェック確認 |

### ファイル名になる値

成果物のファイル名・パスに使われる値。共通 args の `run_id` と `stacks[]` のほか、各 wf の引数の表で「ファイル名になる値」と書いたものが当たる。

- 文字・数字で始まり、文字・数字・`.`・`_`・`-` だけで書く
- それ以外は `args 構造不足`

---

## 起動の前に

- wf を起動するかの判断は `sv-mode.md`「wf カタログ」に従う。重いものは慎重に選び、軽いものも乱発しない
- 担当の数を決める引数 (方向・領域・案・論者・観点の数、ラウンド数) は、問いに要る分だけにする
- 外部システムの調査を任せるとき: DB・外部 API などへの接続を wf のエージェントに任せる前に、SV 自身が軽い確認を一度行う (エージェントの実行中に初めて許可を求められて止まるのを避ける)

---

## 実行中の wf の扱い

- wf が動いているかは証拠で決める。担当の記録の末尾が割り込みの印で終わっていれば止まった、wf の実行記録に結果の行があれば完了、どちらも無ければ未完了 (止まってはいない)。記録の更新が止まっていることは、止まった根拠にしない。判断がつかなければ起動し直さず、ユーザに確かめる (二重に起動すると、同じファイルを 2 つの wf が触る)
- 担当の作業場所に手を出す前と、担当を止める前に、担当の記録の末尾を読み、今何をしているかを確かめる。担当のプロセスを止めるのも介入にあたる
- 担当のテストが CPU ほぼ 0% か高い使用率のまま数分続いたら、担当の記録の末尾を読んで状況を判断し、必要ならプロセスを止める。担当がコマンドの中で止まっている間は、連絡帳の指示は届かない
- 作業ツリーの照合: 起動の直前に `git stash create` で作業ツリーに触れない控えを作り、控えの木 (`git rev-parse <控え>^{tree}`) 同士で比べる。未 commit の変更が無いと `git stash create` は何も出力しないので、そのときは `HEAD` の木を使う。未追跡の新しいファイルは控えに入らないので、別にハッシュを控える。変更ファイルを 1 件ずつ数え上げて照合し、ずれていたら控えから戻してから指摘を検討する。intent-to-add のファイルがあると `git stash create` は失敗するので、そのときは変更ファイル全部のハッシュを `shasum` で控え、`shasum -c` で比べる

---

## セルフチェック証跡

レビュー系 wf (`sv-review-plan` / `sv-review-changes` / `sv-comprehensive-review`) は `selfcheck_path` を必須とする。作成手順と内容の目安は `sv-mode.md` の「実施上の原則」のレビュー必須を参照。

- wf はレビュー本体の前に、軽量エージェントで証跡を確認する。見るのは「実施したことが読み取れ、対象の規模に対して妥当か」だけで、内容の正しさは検証しない
- 不備があればレビュー本体を起動せず `status: 'rejected'` を返す (`rejection.reason` に理由)。SV はセルフチェックをやり直して証跡を補い、再起動する
- `selfcheck_path` 自体を渡し忘れた場合は、他の必須キーと同じく `args 構造不足` の escalation になる

---

## 起動例

`sv-review-changes` の起動例:

```
Workflow({
  name: 'sv-review-changes',
  args: {
    tmp_base_dir: '/path/to/project/tmp',
    run_id: '20260710-123456-abc123',
    project_root: '/path/to/project',
    wf_specific: {
      change_scope: {
        files: ['src/foo.py', 'tests/test_foo.py'],
        commit_range: 'uncommitted',
      },
      selfcheck_path: '/path/to/project/tmp/selfcheck_foo.md',
      context: '変更の意図をここに書く',
      focus_areas: ['特に見てほしい観点 1', '観点 2'],
    },
  },
})
```

規約・memory 類のディレクトリ (auto memory 等) があるときは `project_memory_path` も渡す。スタックを判断したら `stacks` も渡す (例: `stacks: ['rails']`)。

---

## よくある間違い

wf に固有の間違いは `usage/<wf名>.md` にある。

- **`args` を文字列で渡す** (`JSON.stringify()` した結果や、引用符で包んだ JSON) → エスケープ崩れで解釈できず即失敗しやすい。オブジェクトをそのまま渡す
- **`args` に長文・コード片を直接埋め込む** → md ファイルに書いてパスを渡す
- **`args` に長い配列を入れる** (数十件のファイルの一覧など) → 文字列として届いて、起動の時点で失敗することがある。ファイルはディレクトリ単位にまとめて件数を減らす
- **必須の共通引数 (`tmp_base_dir` / `run_id`) を渡し忘れる** → エージェントを起動する前に `args 構造不足` で返る。`run_id` は script 内で時刻・乱数を使えないため、必ず SV が Bash で採番する
- **レビュー系 wf に `selfcheck_path` を渡さない、または中身のない証跡を渡す** → レビューは実施されない (`args 構造不足` または `rejected`)
- **`checkpoint_declarations` に表に無い名前を入れる** → `args 構造不足` になる。名前の無い宣言 (「レビュー結果を見せて」など) は wf に渡さず、SV が結果を受け取った時点で止まる
- **配置されていないスタック名を `stacks` に渡す** → 担当は未配置として続けるだけで、知識は届かない。起動前に `~/.claude/stacks/<名前>/index.md` の有無を確かめる
- **`model_overrides` に存在しない役割キーを入れる** → `args 構造不足` になる (打ち間違いが黙って無視されない)。役割キーは「モデルの指定」の表を参照

---

## エラー対応

wf 起動が `args 構造不足: N 件` を含む escalation で返ってきたら、`details` フィールドに問題のあるキーと内容 (不足・型違反・許容値外・重複・存在しない参照) が入っている。該当キーを直して再起動する。必須の配列は空配列も不足とみなす。`details` が「args を JSON オブジェクトとして解釈できない」の場合は、`args` を文字列で渡していないか確認し、オブジェクトで渡し直す。

例:
```
"details": [
  "args.tmp_base_dir が不足 (required)",
  "args.wf_specific.change_scope が不足 (required)"
]
```
