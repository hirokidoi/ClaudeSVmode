# SV モードキットの導入

workflow (wf) を組み合わせて案件を進める SV (スーパーバイザー) モード一式。運用ルールは `sv-mode.md`、wf の概要は `workflows/README.md` を参照。

## 概要

キットの中身は次のとおり。

| ファイル | 役割 |
|---|---|
| `sv-mode.md` | SV モードの進め方 (導入先の CLAUDE.md の指示で SV が読む) |
| `pm-mode.md` | PM 体制の進め方 (複数のセッションの SV を PM のセッションが束ねる。導入先の CLAUDE.md の指示で PM と SV が読む) |
| `CLAUDE.snippet.md` | 導入先の CLAUDE.md に足す行 |
| `workflows/` | wf 本体と、その使い方の文書 |
| `workflows/pm/` | PM 体制の SV の立ち上げ・セッション一覧のスクリプトと、その検査 |
| `roles/` | wf の担当や専属担当などのエージェントが読む役割定義 |
| `stacks/` | 技術スタック別の補足知識 (パック)。作り方と足し方は `stacks/README.md` |
| `settings.snippet.json` | wf が確認なしで動くための許可設定と、連絡帳のフック設定 |
| `UPDATING.md` | 更新の手順 (配置しない) |

利用者が自分で作るファイル (`sv-mode.local.md`・`roles/local/`) はキットに含まれない。「利用者の追記」を参照。

導入の流れは、配置 → CLAUDE.md への書き足し → 許可設定 → フック設定 → 確認。PM 体制を使う場合の追加の設定は「PM 体制の使い方に関わる設定」を参照。更新は `UPDATING.md` を参照。

## 前提

- Claude Code の Workflow が使えること
  - Workflow は v2.1.154 で入った機能。このキットの動作を確かめた版は v2.1.285
  - 使えるかの確かめ方: Claude Code で `/workflows` を開ける。開けなければ、次を順に確かめる
  - 既定の状態はプランや利用経路で異なる
    - Pro: 既定で無効
    - Max・Team・Enterprise、Anthropic API・クラウド経由 (Amazon Bedrock・Google Cloud・Microsoft Foundry) での利用: 既定で有効
  - 有効にする手順 (全プラン共通): `/config` の「Dynamic workflows」をオンにする。設定ファイルで書くなら `enableWorkflows: true`。`/config` で操作すれば、設定ディレクトリの場所を気にしなくてよい
  - 無効にされている原因ごとの対処
    - 利用者自身の設定ファイル (ユーザ・プロジェクト・ローカル) に `disableWorkflows` がある、またはシェルで環境変数 `CLAUDE_CODE_DISABLE_WORKFLOWS=1` を設定している: それを外せば使える (`enableWorkflows` では打ち消せない)
    - 組織の管理設定 (managed settings) や管理画面で無効にされている: 利用者の設定では有効にできない。管理者に有効化を依頼する
- wf の Bash は macOS / Linux のシェルを前提にする (`mkdir -p` / `cp` / `diff` / `date`)
- 連絡帳のフックは jq を使う。jq が無ければ、フックを入れていないのと同じ動きになる (「フック設定」参照)
- PM 体制のスクリプト (`workflows/pm/`) は macOS と Linux で動く。SV の立ち上げは、macOS では osascript で Terminal か iTerm を操作するか tmux を使い、Linux では tmux を使う。セッション一覧は jq を使う。PM 体制を使わなければ要らない
- レビュー系 wf は、git があれば差分を、無ければ対象ファイルの全文をレビューする
- プロンプトと文書は日本語。成果物の言語は導入先の言語設定に従う

## 配置

| このフォルダ | 配置先 |
|---|---|
| `sv-mode.md` | `~/.claude/sv-mode.md` |
| `pm-mode.md` | `~/.claude/pm-mode.md` |
| `workflows/` | `~/.claude/workflows/` |
| `roles/` | `~/.claude/roles/` |
| `stacks/` | `~/.claude/stacks/` |

wf・roles・stacks はこのパスを固定で参照するので、配置先は変えない。

役割ファイル名 (designer / implementer / investigator / reviewer / verifier) は一般的なので、先に同名のファイルが無いか確かめる。既にあれば上書きになる。`~/.claude/roles/local/` と `~/.claude/sv-mode.local.md` はキットに含まれないので、配置のコマンドで上書きも削除もされない。

```sh
ls ~/.claude/roles ~/.claude/workflows ~/.claude/stacks
```

フォルダが無ければ `No such file or directory` と出る。その場合は同名のファイルも無いので、そのまま進めてよい。

キットのフォルダで次を実行する。

```sh
mkdir -p ~/.claude
cp -R workflows roles stacks ~/.claude/
cp sv-mode.md pm-mode.md ~/.claude/
```

### 設定ディレクトリの注意

- `~/.claude` がシンボリックリンクの場合: 配置はそのままでよい。許可設定にはリンクのパスと実際のパスの両方を書く (「許可設定」参照)
- `CLAUDE_CONFIG_DIR` で設定ディレクトリを移していて `~/.claude` が無い場合: `ln -s "$CLAUDE_CONFIG_DIR" ~/.claude` で `~/.claude` からたどれるようにする。wf は設定ディレクトリの `workflows/` から読まれ、プロンプトの `~/.claude/roles/...` と `~/.claude/stacks/...` はホームから読まれるため、両方が同じ場所を指す必要がある
- `CLAUDE_CONFIG_DIR` を使っていて、`~/.claude` が別の実体として存在する場合: このキットはそのままでは動かない (wf は設定ディレクトリ側、roles と stacks はホーム側を見るため)。どちらかに寄せる

## CLAUDE.md への書き足し

- `CLAUDE.snippet.md` の内容を `~/.claude/CLAUDE.md` の末尾に足す (無ければ作る)
- 足した後に、既存のルールと食い違いが無いかを確かめる。特に見る点は次のとおり。食い違う場合は、どちらを優先するかを CLAUDE.md に書く
  - サブエージェントの使い方 (SV モード中に Agent ツールを使うのは、専属担当と割り込み対応だけ)
  - 変更後のレビュー (SV モード中は必須)
  - 承諾の取り方
  - 作業ファイルの置き場
- PM 体制を使う前に、CLAUDE.md の「承諾」「push」「作業ファイル」「質問」に関する規則を探して、次の表に当てる

  | 点 | 起こりうる食い違い | 決め方 |
  |---|---|---|
  | 承諾の取り方 | 「承諾はそのセッションのユーザから」「push の前に必ず承諾」と、PM が中継した承諾 | PM 体制の SV で、PM が中継した承諾 (ユーザが PM のセッションで出したもの) をそのセッションの承諾に含めるかを決める。含めるなら CLAUDE.md に「PM 体制では承諾の取り方について pm-mode.md を優先する」と書く。CLAUDE.md が既に「SV モードの案件では承諾の取り方を sv-mode.md に従う」と定めていれば、`sv-mode.md` の PM 体制の節が pm-mode.md の承諾を本書の承諾として扱うので、追記は要らない |
  | 作業ファイルの置き場 | 「プロジェクトの `tmp/` を最優先」と、PM の共通の作業フォルダを `~/tmp/wf-runs` の下に置くこと | 共通の作業フォルダは例外にする。CLAUDE.md が置き場を定めていて、SV モードの優先の対象に置き場が入っていなければ、例外を CLAUDE.md に書く |
  | 質問の数・対話の相手 | 「不明点はユーザに質問」と、SV の質問を PM 経由で上げること | 質問の宛先が PM に変わるだけで、PM がユーザに尋ねる。追記は要らない |

## 許可設定

`settings.snippet.json` の `allow` の要素を `~/.claude/settings.json` の `permissions.allow` に足す (ファイルや `permissions` が無ければ作る)。

| ルール | 用途 |
|---|---|
| `Workflow(sv-...)` | wf の起動 (wf ごとに 1 行) |
| `Read(~/.claude/roles/**)` / `Read(~/.claude/workflows/**)` | エージェントによる役割定義と使い方の読み取り |
| `Read(~/.claude/stacks/**)` | エージェントによるスタックパックの読み取り |
| `Read(~/.claude/sv-mode.md)` / `Read(~/.claude/sv-mode.local.md)` | SV による進め方とアドオンの読み取り |
| `Read(~/.claude/pm-mode.md)` | PM と PM 体制の SV による PM 体制の規則の読み取り |
| `Bash(sh ~/.claude/workflows/pm/launch-sv.sh *)` | PM による SV の立ち上げ |
| `Bash(sh ~/.claude/workflows/pm/list-sessions.sh)` | PM によるセッション一覧の取得 |
| `Edit(tmp/**)` | プロジェクトの `tmp/` (Claude Code を起動したディレクトリ基点) への成果物の書き込み |
| `Edit(~/tmp/wf-runs/**)` | プロジェクトに `tmp/` が無いときの成果物の置き場 |
| `Bash(git rev-parse *)` / `Bash(git diff *)` / `Bash(git status *)` | レビュー系 wf による差分の取得 |
| `Bash(mkdir -p *)` / `Bash(cp *)` | 計画レビューのスナップショットと、設計の修正ループでの前回成果物の退避。wf の作業ディレクトリ内のコピーに使う。`cp` は任意の場所への上書きも確認なしにするので、気になる場合は外してよい (その都度確認になる) |
| `Bash(diff *)` | 修正ループでの前回との差分の確認 |
| `Bash(date *)` | SV による `run_id` の採番 |

- `~/.claude` がシンボリックリンクの場合: 許可ルールは、指定したパスと実際のパスの両方に一致したときだけ効く。`Read(~/.claude/roles/**)` や `Read(~/.claude/stacks/**)` などに加えて、実際のパスのルール (例: `Read(//<実際の絶対パス>/roles/**)`、`Read(//<実際の絶対パス>/stacks/**)`) も足す
- PM 体制の Bash の 2 行は、`~` を含む規則がエージェントの打つ同じ形のコマンドに効くかを確かめられていない。`~` の形に加えて、絶対パスの形 (例: `Bash(sh <ホームの絶対パス>/.claude/workflows/pm/launch-sv.sh *)` と `Bash(sh <ホームの絶対パス>/.claude/workflows/pm/list-sessions.sh)`) も足す。`Bash(*)` のような広い許可があれば、この 2 行は要らない
- `Write(...)` 形式のルールは評価されない。書き込みの許可は `Edit(...)` で書く
- `~/.claude` の下への書き込みは保護されていて、許可ルールでも事前承認できない。作業ディレクトリを `~/.claude` の下にしない
- 作業ディレクトリ: プロジェクトの `tmp/` を使うなら `.gitignore` に入れる。`~/tmp/wf-runs` を使うなら `mkdir -p ~/tmp/wf-runs` で作っておく
- 状況に応じて足すもの
  - `sv-implement` に commit させるなら `Bash(git add *)`・`Bash(git commit *)` と、commit の書式を直近の履歴に合わせるための `Bash(git log *)`
  - テストを実行させるなら、そのコマンド。検証の手順に `cwd` を使うと `cd` を含む形で実行されるので、許可の確認が出ることがある
  - `sv-implement` の試作モードで隔離した worktree を使うなら、SV が用意と片付けに使う `Bash(git worktree *)`。片付けで作業ブランチを消す `git branch -D` は、許可に入れずその都度確認にする
  - `sv-acceptance` に動作を確かめさせるなら、その確かめ方で使うコマンド (ビルド・起動など)。テストの実行と同じく、許可が無いと担当はその基準をユーザが見る点に回す
  - 調査担当は他の読み取り系コマンド (`ls` など) を使うことがあり、許可が無いとその都度確認になる
- 実装担当によるプロジェクトのファイル編集は、ふだんの権限モードに従う。default では編集ごとに確認が出て wf が一時停止する。止めたくなければ acceptEdits で進めるか、プロジェクトの `Edit(...)` を許可する
- 広く許可する場合: `Bash(*)` を足すと Bash の個別ルールは不要になる (確認なしで任意のコマンドが走る点に注意)
- SV モードは対話の CLI で使う。wf はバックグラウンドで動くため、`claude -p` で SV モードを使うと、wf の完了を待たずにセッションが終わり、wf が途中で止まることがある (wf を単体で起動した場合の挙動は確かめていない)
- 対話なし (`claude -p` や Agent SDK) で wf を単体で起動する場合は、`Workflow` の許可ルールが必須 (対話の CLI では初回に確認ダイアログが出る)

## フック設定

連絡帳 (wf の実行中に SV と担当がやりとりする仕組み。使い方は `workflows/usage/mailbox.md`) のフックを入れる。

- `settings.snippet.json` の `hooks` にあるイベントごとの要素を、`~/.claude/settings.json` (`CLAUDE_CONFIG_DIR` を使う場合はその設定ディレクトリの `settings.json`) の同じイベントの配列の末尾に足す
  - 既存の要素は残す。同じイベントのフックは並んで動く
  - そのイベントの配列が無ければ、配列ごと足す
- プロジェクトの設定ではなくユーザ設定に入れる。プロジェクト設定は Claude Code を起動したディレクトリのものしか読まれず、どのプロジェクトで wf を動かしても効かせるため
- フックを入れなくても SV モードは動く。その場合、連絡帳は担当が自分で読む動きだけになる
- `disableAllHooks` を使っているとフックは効かない

## 確認

- `sh ~/.claude/workflows/mailbox/test-hook.sh` が `OK` で終わること (jq が無い環境では飛ばす)
- `sh ~/.claude/workflows/pm/test-scripts.sh` が `OK` で終わること (jq が無い環境ではセッション一覧の検査を、tmux が無い環境では tmux の立ち上げの検査を飛ばす。Terminal や iTerm のウィンドウは開かず、tmux は検査専用のサーバだけを使う)
- PM 体制を Terminal か iTerm で使うなら、初回の SV の立ち上げで、ターミナルのアプリを操作してよいかを問う許可のダイアログが出る。ユーザが許す
- Claude Code を再起動し、`/` の補完に `sv-investigate` などが出ることを確かめる
- 試運転: 小さなプロジェクトで「この中の X について調べたい」と頼み、SV が `sv-mode.md` を読む → SV モードの提案 → 承諾 → `sv-investigate` の起動 → 作業ディレクトリに成果物ができる、まで通ることを確かめる。途中で出た許可の確認は、許可設定に足すか判断する
  - フックを入れた場合は、wf の実行中に run ディレクトリ (作業ディレクトリの `wf-<wf 名>/<run_id>/`) の `mailbox/<担当名>/status` が更新されることも確かめる
- 任意: `stacks` を指定して wf を起動し、担当の成果物に「スタックパック未配置」が出ないことを確かめる

## PM 体制の使い方に関わる設定 (任意)

- 立ち上げの既定のターミナル: `~/.claude/sv-mode.local.md` に「PM 体制の既定のターミナルは Terminal」・「iTerm」・「tmux」のどれかを書く。PM はそれを読んで `--terminal` で渡す。書かなければ、macOS では Terminal、Linux では tmux
  - tmux: PM が tmux の中にいれば新しいウィンドウを開く。外にいれば切り離したセッションを作り、つなぐコマンドを PM がユーザに伝える
- 立ち上げの許可モード: 省けば acceptEdits
- 許可モード: PM と SV は auto 以外で使う (auto の安全判定が、作業フォルダや wf の成果物への書き込みを止めることがある)。利用者の既定が auto なら、自分で起動したセッションも auto になる。確かめ方と切り替えの頼み方は `pm-mode.md` の 3

### checklist-gate を使う場合

- 承諾の裏付け: checklist-gate が無くても、PM 体制は `pm-mode.md` の規則だけで動く。その場合、PM が中継した承諾を SV が受け入れるかは Claude が規則に従うことに頼り、機械的な裏付けは無い。checklist-gate があると、push などゲートが見張る操作について、ユーザが PM のセッションで実際に打った発言をゲートが照合し、偽の PM や言い換えた承諾では通らない。ゲートが見張らない操作の承諾は、どちらでも規則に頼る
- 入手: checklist-gate は操作の前に明示的な確認を求める Claude Code のプラグインで、`hirokidoi/claude-plugins` のマーケットプレイスから入れる。PM 体制に対応した版 (3.6.0 以降) が要る。PM と SV は別々のフォルダで起動するので、ユーザのスコープで入れる
- PM と SV のセッションが同じ設定ディレクトリ (`CLAUDE_CONFIG_DIR`) を使う必要がある。`launch-sv.sh` で立ち上げた SV は、PM と同じ設定ディレクトリを引き継ぐ
- auto のままだと gate-ack も止められる

## 利用者の追記 (任意)

キットの更新で上書きされない、自分用の規則の置き場。キットのファイルに手を入れる代わりにここに書けば、更新時のマージが要らない。追記ファイルは、キットのリポジトリ (clone) の中ではなく `~/.claude` の下に作る。

### SV のアドオン

- 置き場: `~/.claude/sv-mode.local.md`
- 書くもの: 自分の環境での SV の振る舞い (通知の手段、wf の使い方、キットより強くしたい規則など)。`sv-mode.md` と食い違う点はアドオンが優先する
- 手順: ファイルを作るだけ。CLAUDE.md に足した snippet が、あれば読むよう SV に指示している

### ロールの追記

- `~/.claude/roles/local/_all.md`: ロール定義を読むすべての担当が読む
- `~/.claude/roles/local/<ロール名>.md`: そのロールの担当だけが読む。ロール名は `roles/` のファイル名 (拡張子なし)。どの担当がどのロール定義を読むかは `stacks/README.md` の「index.md の書き方」節
- 読む順は、ロール定義、`_all.md`、`<ロール名>.md`、スタックパック。食い違うときは、wf のプロンプトの指定 (出力形式など)、`<ロール名>.md`、`_all.md`、ロール定義、パックの順に優先する
- commit 担当とセルフチェック確認は読まない
- 担当は毎回全文を読むので、短く保つ
- 許可設定は `Read(~/.claude/roles/**)` で足りる (`~/.claude` がシンボリックリンクなら、実際のパスの `roles/**` のルールも要る。「許可設定」参照)

## 更新と取り外し

- 更新: `UPDATING.md` に従う。同じ名前のスタックパックは上書きされる (自分で足すパックは別の名前で置く。詳細は `stacks/README.md`)
- 取り外し: CLAUDE.md から足した行を消す。`~/.claude/settings.json` に足した許可ルールと hooks の要素を消す。`~/.claude/sv-mode.md`、`~/.claude/pm-mode.md`、`~/.claude/workflows/pm/`、`~/.claude/workflows/sv-*.js` と関連文書、`~/.claude/roles/` のキット由来のファイル (designer / implementer / investigator / reviewer / verifier)、`~/.claude/stacks/` のキット由来のパックは、中身を確かめてから削除する。利用者の追記 (`sv-mode.local.md` と `roles/local/`) は自分のファイルなので、要らなければ消す
