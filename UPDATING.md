# キットの更新

キットを新しい版に取り込む手順。初めての導入は `INSTALL.md` を参照。

## 手元の版の確かめ方

```sh
cat ~/.claude/workflows/VERSION
```

ファイルが無ければ 1.0.0。

## 取り込み方

1.2.0 以降、自分用の規則は利用者の追記 (`INSTALL.md` の「利用者の追記」) に置ける。キットのファイルに手を入れず追記だけで済ませていれば、「手を入れていない場合」の手順で更新できる。

### 手を入れていない場合

`INSTALL.md` の「配置」と同じコマンドで上書きする。そのあと、下の「版ごとの変更」のうち、手元の版より新しく、新しい版までのすべての版について、「無くなったファイル」の項にあるものを `~/.claude` から消し、「設定」の項を `~/.claude/settings.json` と `~/.claude/CLAUDE.md` に足す。古い版の項から順に当て、項に置き換えの指示があれば、足さずにその指示どおり置き換える。

### 手を入れている場合

Claude Code に頼む。キットのリポジトリ (`git clone` したもの) で `git pull` を実行して新しい版のタグまで取り込み、その中で次の文面を使う。`<手元の版>` と `<新しい版>` は置き換える。

```text
~/.claude に配置している SV モードキットを、v<手元の版> から v<新しい版> に更新してください。
キットのリポジトリは今のフォルダです。旧版と新版は git のタグ v<手元の版> と v<新しい版> を使います。INSTALL.md と UPDATING.md は v<新しい版> のものを読みます。
対象は INSTALL.md の「配置」の表にあるもの (sv-mode.md・pm-mode.md と workflows・roles・stacks の下) だけです。リポジトリでのパスが、そのまま ~/.claude の下のパスになります。
~/.claude/sv-mode.local.md と ~/.claude/roles/local/ は私のファイルです。変更・削除しないでください。

1. 旧版から新版までの、対象の変更ファイルの一覧を作り、書き換える前に私に見せて承諾を得てください。
2. 新版で増えたファイルは、そのまま ~/.claude にコピーしてください。ただし手元に同じ名前のファイルがあれば、上書きせずに私に見せてください。
3. 変わったファイルは、~/.claude の手元のファイルが旧版と同じなら新版で上書きしてください。
   違っていれば git merge-file -p <手元> <旧版> <新版> で 3 者マージしてください。
   旧版と新版のファイルは git show v<版>:<パス> で一時ファイルに取り出し、マージの結果は確かめてから手元のファイルに書き戻します。
   衝突があれば私に見せて決めてもらい、私の変更を残す側に倒してください。
   新版で無くなったファイルは、手元のファイルが旧版と同じなら消し、違っていれば消さずに私に見せてください。
4. UPDATING.md の「版ごとの変更」のうち、v<手元の版> より新しく v<新しい版> までのすべての版の「設定」の項を、古い版から順に見て、~/.claude/settings.json と ~/.claude/CLAUDE.md に足してください。
   足し方は INSTALL.md の「CLAUDE.md への書き足し」「許可設定」「フック設定」に従い、既存の内容は消さないでください。
   ただし項に置き換えの指示があるものは、足さずにその指示どおり置き換え、置き換える前後を私に見せてください。
5. 終わったら bash ~/.claude/workflows/check-prelude.sh と sh ~/.claude/workflows/mailbox/test-hook.sh を実行してください (後者は 1.1.0 以降で、jq が無い環境では飛ばす)。1.4.0 以降は sh ~/.claude/workflows/pm/test-scripts.sh も実行してください (jq が無い環境では一覧の検査を飛ばす)。
```

### ZIP で入手した場合

- 旧版と新版の ZIP を、GitHub のリポジトリの Releases か Tags から版を選んで入手し、別々のフォルダに展開する
- 上の文面の 2 行目 (「キットのリポジトリは今のフォルダです。」で始まる行) を、次の 1 行に置き換えて使う。`<旧版のフォルダ>` と `<新版のフォルダ>` は、展開してできたフォルダのうち `INSTALL.md` があるフォルダに置き換える

  ```text
  旧版は <旧版のフォルダ>、新版は <新版のフォルダ> に展開してあります。git show の代わりに、それぞれのフォルダのファイルを使います。INSTALL.md と UPDATING.md は新版のフォルダのものを読みます。
  ```

- 3 者マージに `git merge-file` を使うので、git は要る (リポジトリの clone は要らない)

## 版ごとの変更

新しい版を上に並べる。

### 1.8.0

進め方の既定の見直し。設計・実装・修正は専属担当を既定にし、受け入れ確認と PM の確認は、手間が分かることに見合うかで組む。wf の動きは変わらない。

- 増えたファイル: なし
- 変わったファイル (手を入れていればマージ)
  - `sv-mode.md`: 専属担当の項 (既定にする・wf を使う条件・続きの改修・伝え方・承諾済みのときは設計で止まらない) と、それに伴う規則 (本筋の作業の任せ方と割り込み、チェックポイントの既定、呼び出し順の表、設計を省ける条件)。`sv-acceptance` の目的と入れる条件 (標準で入れる規則は無くなる)、呼び出し順の表への追加。確認の組み方 (SV に常に求めること)。「コンテキスト保護」の節は無くなる
  - `pm-mode.md`: PM が自分で確かめる場面 (9)
  - `workflows/usage/dedicated-agent.md`: 設計が既にあるときの最初の指示
  - `workflows/usage/sv-acceptance.md`: 目的、確かめることの決め方、直した後に確かめ直す範囲
  - `workflows/README.md`: システムの位置づけ、基本方針 (専属担当)
  - `workflows/design-docs/_common.md`: 設計判断の記録 (18.1・18.2・18.16・18.18)
  - `workflows/design-docs/sv-acceptance.md`: 確かめ直す範囲の参照
  - `workflows/VERSION`
- 無くなったファイル: なし
- 配置しない文書の変更
  - `README.md`: 概要・特徴・使い方 (専属担当)
  - `INSTALL.md`: CLAUDE.md と食い違いやすい点 (Agent ツールの使い方)
  - `UPDATING.md`: 1.8.0 の項
- 設定: `settings.json`・`CLAUDE.md` への追加はない
- roles は変わらない
- 使い方の変化: 設計と実装は、SV が専属担当で進めるのが既定になり、設計がまとまった時点で承諾を求める (直し方が承諾済みなら止まらない)。これまでどおり wf で進めたいときは、そう頼むか、`sv-mode.local.md` に書く

### 1.7.0

運用の規則の追加。規模の見積もり方、対話で先に示すこと、wf の結果の確かめ方、レビューの頼み方、実行中の wf の扱いを足した。wf の動きは変わらない。

- 増えたファイル: なし
- 変わったファイル (手を入れていればマージ)
  - `sv-mode.md`: 提案しない条件 (変更ファイルの件数の数え方)、対話フェーズ (下見・古いコードの全体の点検・セッションで終える範囲)、自律進行シグナル (🟢 の前に利用者から見える挙動を並べる)、作業ツリーの控えの対象 (レビュー系の wf と、止めた wf の後)、品質担保 (設計書の前提・調査の件数・担当の診断の確かめ)、`sv-review-plan` を通す対象 (ユーザに渡す手順)、レビュー必須 (ユーザの指摘で直したときの順、省かない理由、未対応の指摘の報告、巡の回数)、レビューの依頼の書き方 (足切り、厚みの寄せ方)
  - `workflows/USAGE.md`: `project_memory_path` の渡し方、「実行中の wf の扱い」の節
  - `workflows/usage/sv-review-changes.md`: `context` に書くこと
  - `workflows/usage/sv-comprehensive-review.md`: 観点を外したときの扱い
  - `workflows/design-docs/_common.md`: wf を作る・直した後の確認 (17.5)
  - `workflows/VERSION`
- 無くなったファイル: なし
- 配置しない文書の変更
  - `UPDATING.md`: 1.7.0 の項
- 設定: `settings.json`・`CLAUDE.md` への追加はない
- roles は変わらない
- 使い方の変化: 中核の変更が 1 か所に集まり、残りが機械的な変更の作業には、ファイル数が多くても SV モードを提案しなくなる。ユーザの指摘で見た目や機能を直したときは、レビューの前に確認を求める。利用者の追記 (`sv-mode.local.md`) に同じ趣旨の規則を書いていれば、消してよい

### 1.6.0

担当の分け方と確かめ方の見直し。互いの決定に依存する部分は 1 人の実装担当にまとめ、総合レビューは既定で 1 人が全観点を見る。受け入れ基準は実装の前に書き出し、プロジェクトどうしの取り決めは実行して確かめる。進め方の選択肢として、同じ担当が設計・実装・修正を続けて受け持つ「専属担当」を足した。

- 増えたファイル (そのままコピー)
  - `workflows/usage/dedicated-agent.md`
- 変わったファイル (手を入れていればマージ)
  - `sv-mode.md`: 自律進行シグナルの判定基準の「完了条件」(受け入れ基準の書き出し)、`sv-acceptance` を標準で入れる条件 (コストに見合うかの判断の対象外にする)、wf カタログの `sv-comprehensive-review` の重さと `sv-acceptance` の使いどころ。専属担当の項 (提案の仕方を含む) と呼び出し順の表の行、それに伴う規則 (開始地点の判断、本筋を wf で行う規則の例外、作業ツリーの控え、チェックポイントの既定、`sv-review-plan` を通す対象、レビューの時期と指摘への対応、セルフチェックの分担、専属担当の連絡帳)
  - `pm-mode.md`: 9 節 (取り決めを実行して確かめられる形でも用意する)、10 節 (完了の報告の前に両側をつないで確かめる)
  - `workflows/sv-comprehensive-review.js`: `optimize_for` の既定を `'wall_clock'` から `'tokens'` に変えた。失敗した観点の再実行の案内に `optimize_for` の指定を足した
  - `workflows/USAGE.md`: `outputPath` を返す wf の一覧
  - `workflows/usage/sv-comprehensive-review.md`・`workflows/design-docs/sv-comprehensive-review.md`: 既定の変更と、観点ごとに担当を分ける場面
  - `workflows/usage/sv-implement.md`・`workflows/design-docs/sv-implement.md`: components の切り方
  - `workflows/README.md`: 基本方針の例外 (専属担当)
  - `stacks/README.md`: パックの読み手 (専属担当)
  - `workflows/usage/mailbox.md`: 専属担当の連絡帳への参照
  - `workflows/design-docs/_common.md`: 作業フォルダの構成 (4)、設計判断の記録 (18.2、18.18)
  - `workflows/VERSION`
- 無くなったファイル: なし
- 配置しない文書の変更
  - `README.md`: 特徴と使い方 (専属担当)
  - `INSTALL.md`: 役割定義の読み手と、CLAUDE.md と食い違いやすい点 (専属担当)
  - `UPDATING.md`: 1.6.0 の項
- 設定: `settings.json`・`CLAUDE.md` への追加はない
- roles は変わらない
- 使い方の変化: `sv-comprehensive-review` の既定の返り値が、観点ごとの `lensMdPaths` から 1 つの `outputPath` に変わる。以前の動きにするには `optimize_for: 'wall_clock'` を渡す。話しながら形にしたい作業では、SV が専属担当で進めることを提案する。承諾しなければ、進め方は変わらない

### 1.5.1

checklist-gate を使う環境だけが対象。変わるのは `pm-mode.md` の 13 節 (checklist-gate を使う環境) だけなので、checklist-gate を使っていなければ、上書きしても規則は変わらない。

PM 体制の割り当てを「OK」とだけ答えて受けるときの手順を、checklist-gate 3.6.0 の招待の登録 (`gate-pm invite`) に合わせた。PM が問う直前に招待を登録し、SV は招待のメッセージの発言番号だけで結び付く。尋ねた文面を写して渡す手順は無くなった。

- 増えたファイル: なし
- 変わったファイル (手を入れていればマージ)
  - `pm-mode.md`: 13 節 (checklist-gate を使う環境) だけ。割り当てを肯定の返事で受けるときの登録・問いの書き方・`gate-pm status` での確かめ方、SV が入るときの join の書き方
  - `workflows/VERSION`
- 無くなったファイル: なし
- 配置しない文書の変更
  - `INSTALL.md`: 「checklist-gate を使う場合」の対応する版
  - `UPDATING.md`: 1.5.1 の項
- 設定
  - checklist-gate を 3.6.0 以降に更新する。PM と SV のセッションの両方で新しい版が動いている必要がある (更新の後に Claude Code を再起動する)。3.5.x のままでは `gate-pm invite` が使えない
  - `settings.json`・`CLAUDE.md` への追加はない
- roles は変わらない

### 1.5.0

ふわっとした依頼から完成まで、止まる点を絞って進めるための規則と wf の追加。止まる点・導入先の制約の規則、イチオシを磨く `sv-shape`、受け入れ基準を動作で確かめる `sv-acceptance`、`sv-implement` の試作モード。

- 増えたファイル (そのままコピー)
  - `workflows/sv-shape.js`・`workflows/sv-acceptance.js`
  - `workflows/design-docs/sv-shape.md`・`workflows/design-docs/sv-acceptance.md`
  - `workflows/usage/` の下のすべて (wf ごとの使い方と連絡帳。`USAGE.md` から分けたもの)
- 変わったファイル (手を入れていればマージ)
  - `sv-mode.md`: 使い方の読み方 (共通の `USAGE.md` と `usage/mailbox.md` はセッションで初めて wf を起動する前に、`usage/<wf名>.md` はその wf を計画に入れる前に読む)、止まる点・導入先の制約 (C)、自律進行シグナルの判定基準の「止める場所」(止まる点)、止まらない条件、試作の扱いとレビュー必須の対象外、wf カタログ (各 wf の重さの目安と、工程に入れる前にコストに見合うかを判断する規則) と呼び出し順、`sv-shape` の使いどころと `sv-acceptance` を置く位置 (呼び出し順の表と、その下の注記)。wf の動かし方の細目は USAGE.md へ移し、全体の言い回しを圧縮している (移した細目の規則は変わらない)。節の並びを判断の順に変えている (止まる点・導入先の制約・エスカレーションを C に、設計を省ける条件と試作を呼び出し順の後に)。並べ替えと重なりの削除では規則は変わらない。このほかに変わる規則: 実施フェーズ (wf が止まる条件を実行中のターンの中断に特定、割り込みで Agent ツールを使うときのロール定義と `Explore`。レビュー wf の実行中の変更で止めて回し直す定めは削った)、レビュー必須 (起動後に対象を変えない原則と、実行中の小さな変更を連絡帳で伝える扱い)、品質担保 (ツール実行が無いか短すぎる完了と成果物の path の確かめ、wf の後に残るテストのプロセス)
  - `workflows/sv-implement.js`: 試作モード (`mode`・`prototype_options`)。通常モードの振る舞いは変わらない
  - `workflows/USAGE.md`・`workflows/README.md`: `USAGE.md` はどの wf でも要る部分だけにし、wf ごとの引数・返り値・判定・固有の間違いは `usage/<wf名>.md` へ、連絡帳は `usage/mailbox.md` へ分けた (SV が使う wf の分だけ読むため。`USAGE.md` に手を入れていれば、移った先のファイルにマージする)。新しい wf の引数・返り値・判定の読み方・モデルの役割、受け入れ基準の書式、起動の前に確かめること (担当の数を決める引数の絞り方)、「よくある間違い」の `args` の長い配列、試作モードと置き場の用意、`sv-implement` の components の切り方・外部システム調査の前の確認・連絡帳の見張り方 (sv-mode.md から移したもの)。`workflows/README.md` の共通引数・返り値・ユーザから見た挙動・SV の責務の要約は削り、モデル方針は基本方針の 1 項にまとめた
  - `workflows/check-prelude.sh`: 新しい wf の持つブロック
  - `workflows/_prelude.js.md`: 使用方法の表 (prelude のコードは変わらない)
  - `workflows/design-docs/_common.md`・`workflows/design-docs/sv-implement.md`: 担当の表・設計判断ほか (「wf カタログの粒度」の置き場の線引きを含む)
  - `stacks/README.md`: 読み手の対応と、受け入れ確認向けの知識の置き方
  - `workflows/VERSION`
- 無くなったファイル: なし
- 配置しない文書の変更
  - `INSTALL.md`: 状況に応じて足す許可、連絡帳の使い方の参照先
  - `README.md`: 特徴と使い方
  - `UPDATING.md`: 1.5.0 の項
- 配置しないその他のファイルの変更
  - `settings.snippet.json`: `Workflow(sv-shape)`・`Workflow(sv-acceptance)`
- 設定
  - `settings.json` の `permissions.allow` に `Workflow(sv-shape)` と `Workflow(sv-acceptance)` を足す。手順は `INSTALL.md` の「許可設定」
  - `CLAUDE.md` への追加はない
- roles は変わらない
- 使い方の変化: 🟢 の項目は変わらない

### 1.4.1

PM 体制の 2 点の修正。PM と SV のどちらかの名前が途中で変わると (`/rename` など)、古い名前宛ての SendMessage が届かず音信不通になっていたので、変わらない宛先 (`uds:` で始まる) でやりとりする。SV の立ち上げに tmux を足し、Linux でも立ち上げられるようにする。

- 増えたファイル: なし
- 変わったファイル (手を入れていればマージ)
  - `pm-mode.md`: 「受け渡し」の宛先の項と、SV の集め方・SV になったときの宛先の参照、立ち上げの tmux、立ち上げに失敗したときの集め方、PM と SV の許可モード (auto 以外で動かす・自分のモードと SV のモードの確かめ方)、SV からユーザに伝えることは PM 経由 (許可ダイアログ・切り替えの依頼・join の拒否を含む)
  - `workflows/pm/launch-sv.sh`: `--terminal tmux` (既定は macOS で Terminal、ほかで tmux。起動元の `XDG_RUNTIME_DIR` を起動の文で渡す)、`!` を含むパスを拒む (csh 系のシェルで起動の文が壊れるため)
  - `workflows/pm/list-sessions.sh`: 宛先の列
  - `workflows/pm/test-scripts.sh`: tmux の立ち上げと宛先の列の検査
  - `workflows/VERSION`
- 無くなったファイル: なし
- 配置しない文書の変更
  - `INSTALL.md`: 前提・許可設定の絶対パスの例・確認・PM 体制の既定のターミナル・PM と SV の許可モード・checklist-gate を入れるスコープ
  - `README.md`: 動作環境
  - `UPDATING.md`: 1.4.1 の項
- 設定: なし
- 任意: 立ち上げに tmux を使うなら、`sv-mode.local.md` の既定のターミナルに tmux を書ける。書き方と既定は INSTALL.md の「PM 体制の使い方に関わる設定」
- roles は変わらない

### 1.4.0

PM 体制 (プロジェクトごとの SV のセッションを PM のセッションが束ねる進め方) の追加。導入済みの環境に足す形で、利用者の追記・自作のスタックパック・CLAUDE.md の独自の規則・settings.json の既存の許可とフックには触れない。

- 増えたファイル (そのままコピー。手元に同じ名前のファイルがあれば上書きせずに見せる)
  - `pm-mode.md` (`~/.claude/pm-mode.md` に置く)
  - `workflows/pm/` の `launch-sv.sh`・`list-sessions.sh`・`test-scripts.sh`
- 変わったファイル (手を入れていればマージ)
  - `sv-mode.md`: 「PM 体制の SV」の節。重複と理由の注釈の整理 (規則は変わらない。「実施上の原則」の「wf を経由する」の節は「実施フェーズ」に統合)
  - `workflows/VERSION`
- 無くなったファイル: なし
- 配置しない文書の変更
  - `INSTALL.md`: 配置の表・前提・CLAUDE.md の食い違いの決め方・許可設定・確認・PM 体制の使い方に関わる設定・取り外し
  - `README.md`: 特徴と使い方
  - `UPDATING.md`: 1.4.0 の項と、更新の依頼の文面
- 配置しないその他のファイルの変更
  - `CLAUDE.snippet.md`: PM 体制の入口の段落
  - `settings.snippet.json`: `Read(~/.claude/pm-mode.md)`・`Bash(sh ~/.claude/workflows/pm/launch-sv.sh *)`・`Bash(sh ~/.claude/workflows/pm/list-sessions.sh)`
- 設定
  - `settings.json` の `permissions.allow` に上の 3 行を足す。手順と足し方の注意 (絶対パスの形・シンボリックリンク・広い許可) は `INSTALL.md` の「許可設定」
  - `CLAUDE.md` は、SV モードの節を新しい `CLAUDE.snippet.md` の内容に合わせる (PM 体制の入口の文と、読むファイルの箇条書きを足す)。ファイルごと置き換えない。節の中に自分で書き足した内容は残す
- 食い違いの決め方: PM 体制を使う前に、CLAUDE.md の「承諾」「push」「作業ファイル」「質問」に関する規則を `INSTALL.md` の「CLAUDE.md への書き足し」の表に当てて決める
- 触れないもの: `sv-mode.local.md`・`roles/local/`・自分で足したスタックパック・`settings.json` の既存の許可とフック・checklist-gate の `policy.json` と `policy-source.md`。PM 体制はフックを足さず、wf・スタックパックも変えない。担当 (wf の中のエージェント) は `pm-mode.md` を読まない
- 任意
  - 立ち上げに使うターミナルを決めておくなら、`sv-mode.local.md` に書く。書き方と既定は INSTALL.md の「PM 体制の使い方に関わる設定」
  - checklist-gate を使う場合 (使わなくても PM 体制は動く。違いは `INSTALL.md` の「checklist-gate を使う場合」)
    - 承諾の中継を裏付けるには、PM 体制に対応した版 (3.5.0 以降) と、PM と SV が同じ設定ディレクトリを使うことが要る
    - policy に「SV モードの規則を読んだか」の session ack を置いていて、PM 体制の規則も同じ対象にしたければ、そのヒントに `pm-mode.md` を足す。足すなら checklist-gate の edit-config → apply-config の流れで反映する (`policy.json` を直接書かない)
- roles は変わらない

### 1.3.2

`sv-mode.md` とアドオンを CLAUDE.md の `@` で取り込むのをやめ、SV が必要なときに Read する。SV モードを使わない会話の毎リクエストと、wf の担当の文脈に全文が載らないようにする。

- 増えたファイル: なし
- 変わったファイル (手を入れていればマージ)
  - `sv-mode.md`: 「適用範囲」のアドオンと担当の項を、取り込みを前提にしない書き方に
  - `workflows/design-docs/_common.md`: 利用者のアドオンと追記の設計判断
  - `workflows/VERSION`
- 無くなったファイル: なし
- 配置しない文書の変更
  - `INSTALL.md`: 配置の表・CLAUDE.md への書き足し・許可設定・確認・利用者の追記・取り外し
  - `UPDATING.md`: 1.3.2 の項と、設定を当てる順序と置き換えの扱い
- 配置しないその他のファイルの変更
  - `CLAUDE.snippet.md`: 取り込みの行をやめ、Read する指示に
  - `settings.snippet.json`: `Read(~/.claude/sv-mode.md)`・`Read(~/.claude/sv-mode.local.md)`
- 設定
  - `settings.json` の `permissions.allow` に `Read(~/.claude/sv-mode.md)` と `Read(~/.claude/sv-mode.local.md)` を足す。手順は `INSTALL.md` の「許可設定」(`~/.claude` がシンボリックリンクなら実際のパスのルールも要る)
  - `CLAUDE.md` は置き換える: SV モードの節 (snippet で足した見出しと本文) と、`@~/.claude/sv-mode.md`・`@~/.claude/sv-mode.local.md` の行を消し、新しい `CLAUDE.snippet.md` の内容を置く。節の中に自分で書き足した文は残す
- roles は変わらない

### 1.3.1

担当が、自分で起動した処理の終わりを待つループから抜けられなくなるのを防ぐ。

- 増えたファイル: なし
- 変わったファイル (手を入れていればマージ)
  - `roles/designer.md`・`roles/implementer.md`・`roles/investigator.md`・`roles/reviewer.md`・`roles/verifier.md`: 処理の終わりは前景か pid で待ち、`pgrep -f` で待たない
  - `workflows/VERSION`
- 無くなったファイル: なし
- 配置しない文書の変更
  - `UPDATING.md`: 1.3.1 の項
- 設定
  - `settings.json` への追加はない
  - `CLAUDE.md` への追加はない

### 1.3.0

立場を分けた論者に議論させる wf `sv-discuss` の追加。

- 増えたファイル (そのままコピー)
  - `workflows/sv-discuss.js`
  - `workflows/design-docs/sv-discuss.md`
- 変わったファイル (手を入れていればマージ)
  - `workflows/USAGE.md`・`workflows/README.md`: sv-discuss の引数・返り値と一覧
  - `workflows/check-prelude.sh`: sv-discuss の持つブロック
  - `workflows/_prelude.js.md`: 使用方法の表
  - `workflows/design-docs/_common.md`: ファイル名になる値・担当の表・設計判断ほか
  - `sv-mode.md`: wf カタログと呼び出し順
  - `workflows/VERSION`
- 無くなったファイル: なし
- 配置しない文書の変更
  - `README.md`: 用途の一覧
  - `UPDATING.md`: 1.3.0 の項
- 配置しないその他のファイルの変更
  - `settings.snippet.json`: `Workflow(sv-discuss)`
- 設定
  - `settings.json` の `permissions.allow` に `Workflow(sv-discuss)` を足す。手順は `INSTALL.md` の「許可設定」
  - `CLAUDE.md` への追加はない
- roles は変わらない

### 1.2.2

担当が連絡帳を Bash やシェル変数で読んでも、フックが担当と連絡帳を結び付け、新着が担当に届くようにする。

- 増えたファイル: なし
- 変わったファイル (手を入れていればマージ)
  - `workflows/_prelude.js.md` と `workflows/sv-*.js` 8 本: 担当は inbox と outbox を Read ツールで、完全なパスを書いて読む
  - `workflows/mailbox/rules.md`: 同上
  - `workflows/mailbox/hook.sh`: Bash のコマンドに連絡帳のフォルダの絶対パスがあれば結び付ける。inbox・outbox の絶対パスは run ディレクトリが無くても結び付ける
  - `workflows/mailbox/test-hook.sh`: 上の結び付けの検査
  - `workflows/VERSION`
- 無くなったファイル: なし
- 配置しない文書の変更
  - `UPDATING.md`: 1.2.2 の項
- 設定
  - `settings.json` への追加はない
  - `CLAUDE.md` への追加はない
- roles は変わらない

### 1.2.1

wf や Agent ツールで起動した担当 (サブエージェント) が、CLAUDE.md の取り込みで文脈に入る `sv-mode.md` とアドオンを自分に当てはめないようにする。

- 増えたファイル: なし
- 変わったファイル (手を入れていればマージ)
  - `sv-mode.md`: 「適用範囲」に、担当は本書とアドオンの対象外である旨の 1 項
  - `workflows/VERSION`
- 無くなったファイル: なし
- 配置しない文書の変更
  - `UPDATING.md`: 1.2.1 の項
- 設定
  - `settings.json` への追加はない
  - `CLAUDE.md` への追加はない
- roles は変わらない

### 1.2.0

利用者の追記 (SV のアドオン・ロールの追記) の読み込みと、sv-investigate の深掘りの追加。

- 増えたファイル: なし (利用者が作るファイルはキットに含まれない)
- 変わったファイル (手を入れていればマージ)
  - `workflows/_prelude.js.md` と `workflows/sv-*.js` 8 本: 担当がロール定義の後に利用者の追記を読む。追記ファイルや連絡帳が無いことを成果物に書かない
  - `workflows/mailbox/rules.md`: 連絡帳のファイルが無いことを成果物に書かない
  - `workflows/sv-investigate.js`: 上に加えて、深掘りの引数 `deep_dive` と、網羅性チェックの返り値の形式、返り値の `deferredAreas`・`areaMdPaths[].followup`
  - `workflows/USAGE.md`・`workflows/README.md`: sv-investigate の深掘りと、ロール節の説明
  - `workflows/design-docs/_common.md`・`workflows/design-docs/sv-investigate.md`: 同上と設計判断
  - `workflows/VERSION`
  - `sv-mode.md`: アドオンの優先と、wf カタログの sv-investigate
  - `stacks/README.md`: 担当の読み方と優先順位
- 無くなったファイル: なし
- 配置しない文書の変更
  - `INSTALL.md`・`README.md`・`UPDATING.md`: 利用者の追記の案内
- 配置しないその他のファイルの変更
  - `.gitignore`: 利用者の追記ファイルを無視
- 設定
  - `settings.json` への追加はない (追記の Read は `Read(~/.claude/roles/**)` に含まれる)
  - `CLAUDE.md` への追加はない。アドオンを使う場合だけ、取り込みの行を足す (`INSTALL.md` の「利用者の追記」)
- roles は変わらない
- 使い方の変化: sv-investigate の網羅性チェックの md の判定 JSON の形が変わった (`additional_areas_recommended` → `followup_areas`・`confirmation_areas`)。md を読む手順を自分で書いている場合は合わせる

### 1.1.0

連絡帳 (wf の実行中に SV と担当がやりとりする仕組み) の追加。

- 増えたファイル (そのままコピー)
  - `workflows/mailbox/` の `hook.sh`・`rules.md`・`test-hook.sh`
  - `workflows/VERSION`
- 変わったファイル (手を入れていればマージ)
  - `workflows/_prelude.js.md` と `workflows/sv-*.js` 8 本: 連絡帳の場所を担当に渡す仕組みの追加。調査・アプローチ比較の担当には最小の返り値形式を追加
  - `workflows/USAGE.md`: 連絡帳の節の追加
  - `workflows/README.md`・`workflows/design-docs/_common.md`: 連絡帳の説明と設計判断の追加
  - `workflows/design-docs/sv-*.md` (sv-design・sv-prototype-ui を除く 6 本): 担当の起動の書き方を prelude の新しい関数に合わせた
  - `workflows/check-prelude.sh`: wf 名の定数と meta の名前が一致するかの検査の追加
  - `sv-mode.md`: 連絡帳の原則の追加
- 無くなったファイル: なし
- 配置しない文書の変更
  - `INSTALL.md`・`README.md`: フック設定と更新の案内の追加
- 設定
  - `settings.json` に `settings.snippet.json` の `hooks` を足す。手順は `INSTALL.md` の「フック設定」。jq が要る
  - `CLAUDE.md` への追加はない
- roles は変わらない

### 1.0.0

最初の公開版 (commit `862143d`)。
