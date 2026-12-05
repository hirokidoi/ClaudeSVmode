# wf: sv-shape

## 1. 目的・想定利用シーン

ふわっとした依頼を、独立レビューを通したイチオシ 1 枚に磨く。依頼の困りごとを分解し、作らない案 (既存機能・設定の組み合わせ) を確かめ、複数方向の案を批判役にぶつけて 1 つに絞り、判定の基準を「SV が判定できる部分」と「ユーザの感覚に残る部分」に仕分ける。

- ユーザの中に出来上がりのイメージがまだ無く、方向を誤ると損が大きい・ユーザが頼んだとき
- ユーザ自身が案を並べて比べたいときは `sv-explore-approach` を使う

成果物は必ずユーザに戻るので、チェックポイントは持たない。

## 2. 引数スキーマ (`wf_specific`)

```json
{
  "request": "ユーザの依頼 (原文に近い形)",
  "background": "SV が聞き取った答え・背景・過去の判断 (md のパスを含めてよい)",
  "constraints": ["制約 1", "制約 2"],
  "directions": ["minimal", "root-cause", "workflow"],
  "previous_attempts": "前に「違う」と言われたイチオシの md のパスと、ユーザの反応"
}
```

- 必須は `request` だけ
- `directions` — 案を作る方向のリスト。重複、またはファイル名に使えない文字を含む要素は args 構造不足の escalation。デフォルト (未指定・空配列) は 3 方向。数に上限は設けない (`sv-explore-approach` と同じ)。推奨は 2〜4
  - `minimal`: 手数が最小の変更で、手間の正体を消す
  - `root-cause`: 手間が生まれる元を断つ
  - `workflow`: 使う流れ (手順・画面・運用) を組み替える
- `previous_attempts` — 「違う」と言われた後に、次のイチオシを作るときに渡す。分析担当・仕上げ担当が却下された方向を繰り返さない

## 3. 返り値スキーマ

```javascript
{
  status: 'success' | 'escalation',
  summary: 'イチオシ完成 (N ラウンド)',
  outputPath: '<run-dir>/loop/round-N-output.md',   // 最終ラウンドのイチオシ md
  reviewMdPaths: ['<run-dir>/loop/round-1-review.md', ...],
  analysisMdPath: '<run-dir>/agents/pain-breakdown.md',
  directionMdPaths: [{ direction, mdPath, succeeded }],
  critiqueMdPath: '<run-dir>/agents/critique.md' | null,
  runDir: '<run-dir>',   // 担当の起動後の escalation のとき
  escalation: {...},     // status=escalation のとき
}
```

- `checkpoint_stop` は返さない
- 担当の起動後の escalation は、その時点で存在する path のキーと `runDir` を返す (_common.md §1)。`critiqueMdPath` は、案出しを終えた後で批判役が失敗した escalation では null
- SV は `outputPath` を Read し、ユーザに提示する。集約 md は作らない

**分析 md (分析担当):** 総合評価 / 判定 JSON (`precondition_failed`・`precondition_reason`・`no_build_coverage`: full / partial / none) / 困りごとの分解 (困りごと → 手間の正体) / 作らない案を確かめた結果 (確かめた文書・コードを file:line で、覆う範囲と足りない点) / 案出しへの申し送り / 後回しの候補 / 聞きたいこと (`precondition_failed` のときだけ。ユーザへの問いと推奨の答え)

**方向 md (案出し担当):** 方向 / 案 / 手間の正体への効き方 / 作らない案との関係 / 作るもの (段の見込み) / リスク / 判定 JSON (`precondition_failed`・`precondition_reason`。情報のみ)

**批判 md (批判役):** 総合評価 / 判定 JSON (`recommended`: 方向名・`no-build`・`combination` のいずれか、`no_viable_candidate`・`reason`) / 候補ごとの弱点 (作らない案を含む) / 比較 / 推す候補と理由 / 組み合わせの提案 (あれば)

**イチオシ md (仕上げ担当):**

- `# イチオシ: <案の名前>`
- 総合評価 / 判定 JSON (`confident`・`alternatives_count`) / イチオシ / 推す理由 / 作らない案を確かめた結果 / 判定基準の仕分け / 止まる点 / OK ならその先 / 比較用の案 (`confident: false` のときだけ) / 後回しにした困りごと
- 判定基準の仕分けの書式は `usage/sv-acceptance.md`「受け入れ基準の書式」を正とする。`sv-acceptance` の `criteria_path` にそのまま渡せる

**レビュー md:** `sv-design` と同じ判定 JSON の形 (`pass`・`review_mode`・打ち切りフラグ・`checks`・`revision_required`・`additional_findings`)。重大度と合否は _common.md §5 を正とする。

## 4. 内部エージェント構成

```
[分析フェーズ]
  └─ agent: 分析担当 x 1
     agentType: general-purpose / ロール: designer.md (注記で制作物を分析 md に絞る) / 役割キー: designer
     出力: agents/pain-breakdown.md (analysis.md という名前にしない。報告用のファイルとみなされ、担当の書き込みが拒まれる)

[案出しフェーズ] 方向ごとに並列 fan-out
  └─ agent: 案出し担当 x N (parallel)
     agentType: 指定なし / ロール: designer.md / 役割キー: designer
     入力: 依頼 + pain-breakdown.md
     出力: agents/direction-<方向>.md

[批判フェーズ]
  └─ agent: 批判役 x 1
     agentType: 指定なし / ロール: reviewer.md (注記: 振る舞いの原則だけを使い、合否・重大度・観点チェックは使わない) / 役割キー: judge
     入力: pain-breakdown.md + 生成に成功した方向 md
     出力: agents/critique.md

[仕上げフェーズ]
  └─ agent: 仕上げ担当 x 1
     agentType: general-purpose / ロール: designer.md / 役割キー: designer
     入力: pain-breakdown.md + 方向 md + critique.md + previous_attempts
     出力: loop/round-1-output.md

[レビューフェーズ] 修正ループ最大 3 回
  └─ agent: レビュー担当 x 1
     agentType: general-purpose / ロール: reviewer.md / 役割キー: reviewer
     出力: loop/round-<N>-review.md
     round 2 以降は focused 再レビュー (_common.md §7。sv-design と同じ)
  修正は仕上げ担当が前版を cp で複製し、指摘箇所だけを Edit する
```

- 全体は _common.md §7 のパターンに沿う。ループの骨格 (前版の複製・diff による focused 再レビュー・打ち切りフラグの順) は `sv-design` と同じ
- 判断の理由は _common.md §18.15

**レビューのチェック観点 (`checks` の項目名):**

| キー | 内容 |
|---|---|
| `strongest` | 分析・各方向・批判と照らして、イチオシが一番強い案か。より強い候補や組み合わせを見落としていないか |
| `no_build` | 作らない案を文書・コードで確かめた根拠 (file:line・手順) があり、結論が根拠と合うか |
| `pain_fit` | 分解した手間の正体に効くか |
| `criteria_split` | 仕分けが書式どおりか。SV が判定できる部分を感覚の側に残していないか (その逆も)。判定できる時期が書かれているか |
| `stop_point` | 止まる点・揃えて見せるもの・その先の見通しが、仕分けと矛盾しないか |
| `volume` | 作り込みは 1 つ、1 行の案は `confident: false` のときだけ最大 2 つ、後回しは 1 行ずつ |
| `policy` | プロジェクトポリシー (導入先の規約・memory) |

- 固有の観点は実装内に持つ。`policy` の定義とポリシー参照・重大度・指摘の置き場の記述は Prelude のレビュー観点カタログのブロックを使う (本 wf は core とレビュー観点カタログを持つ)
- `progress` は含めない (レビュー自体がそのフェーズにあたる。_common.md §5)

## 5. エスカレ条件 (wf 固有)

- **分析担当の前提不足 (`precondition_failed`)** — 困りごとが特定できない。→ 分析 md の「聞きたいこと」でユーザに聞き取って再起動 (推奨) / `sv-investigate` で状況を調べてから再起動
- **案出しの過半数が失敗** — `sv-explore-approach` と同じ (再実行 / 方向の選び直し)。個々の案出しの `precondition_failed` は情報のみで、批判役に渡る
- **批判役の `no_viable_candidate`** — どの候補も困りごとに効かない。→ 方向を変えて再起動 (推奨) / 聞き取りを足して再起動
- **担当の実行失敗** — 分析担当・批判役・仕上げ担当・レビュー担当が結果を返さない
- **レビュー担当の打ち切りフラグ** — `sv-design` §5 と同じ順 (前提不成立・構造見直し・件数過多・行き詰まり)。修正ループの上限到達も同じ

## 6. `meta` ブロック案

```javascript
export const meta = {
  name: 'sv-shape',
  description: 'ふわっとした依頼を磨き、独立レビューを通したイチオシ 1 枚を SV に返す',
  whenToUse: '依頼がふわっとしていて、何を作るか (作らないか) から詰めたい時のうち、方向を誤ると損が大きい・ユーザが頼んだ時 (重い wf)',
  phases: [{ title: '分析' }, { title: '案出し' }, { title: '批判' }, { title: '仕上げ' }, { title: 'レビュー' }, { title: '修正ループ' }],
  argsSchema: { ... },   // wf_specific の検証スキーマ (_common.md §19)
}
```

## 7. スクリプト骨格 (処理の順序)

プロンプトの正本は実装 (`sv-shape.js`)。ここでは分岐の順序のみを述べる。

1. args 検証 (共通の Prelude)。`directions` の重複・ファイル名に使えない値を検査し、違反は args 構造不足
2. 分析担当を起動する。結果が得られなければ escalation。`precondition_failed` なら escalation
3. 案出し担当を方向ごとに並列で起動する。成功が過半数に満たなければ escalation
4. 批判役を起動する。結果が得られなければ escalation。`no_viable_candidate` なら escalation
5. 仕上げ担当 (round 1) を起動する。結果が得られなければ escalation
6. レビュー担当を起動する。結果が得られなければ escalation
7. レビュー担当の打ち切りフラグを判定し、該当すれば escalation
8. `pass` なら成功としてループを抜ける。上限ラウンドに達していれば上限到達の escalation
9. 仕上げ担当を修正ラウンドとして起動する (前版の複製 + 指摘箇所の Edit)。結果が得られなければ escalation。6 に戻る
10. `success` を返す

各担当に必ず書くプロンプトの要点:

- 分析担当: 困りごとを分解して手間の正体を特定する。仕組みを足す前に、既存機能・設定の組み合わせで済まないかを文書・コードを読んで確かめ、根拠を file:line で書く。困りごとが複数あれば主に据えるもの 1 つを選び、残りを後回しの候補にする。`previous_attempts` があれば却下された方向を繰り返さない
- 案出し担当: 自分の方向に集中する。作らない案が覆う範囲を踏まえ、足りない部分を狙う
- 批判役: 作らない案を含む全候補の弱点を突いて比べ、推す候補を 1 つ挙げる。合否・重大度は使わない
- 仕上げ担当: 作り込むのは 1 つ。`confident` が false のときだけ 1 行の案を最大 2 つ。判定基準の仕分けは書式の要点をプロンプトに持ち (担当は使い方の文書を読まない)、SV が判定できる部分を最大にし、感覚の部分だけをユーザに残す。判定できる時期を各基準に書く
