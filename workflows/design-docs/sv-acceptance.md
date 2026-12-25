# wf: sv-acceptance

## 1. 目的・想定利用シーン

実装とレビューの後に、SV が判定できる受け入れ基準を実際の動作で確かめ、基準ごとの結果と証拠を残す。コードを読む `sv-comprehensive-review` とは別物。直すのは仕事に含まない。

- 完了の前に、SV が判定できる基準を動かして確かめたい時
- ユーザに戻す点を、確かめられなかった点と感覚の部分だけにしたい時

## 2. 引数スキーマ (`wf_specific`)

```json
{
  "criteria_path": "受け入れ基準の md のパス",
  "context": "何を作ったか (設計書・実装 md のパスなど)",
  "verification_hints": "使える検証手段の手がかり (ビルド・起動のコマンド、テスト用のデータの場所、許される副作用)"
}
```

- 必須は `criteria_path` だけ。基準の md は `## 判定基準の仕分け` の節を `usage/sv-acceptance.md`「受け入れ基準の書式」で持つ。`sv-shape` のイチオシ md をそのまま渡せる
- 共通引数の `project_root` を必須にする。確かめる対象の場所で、確かめ方の既定の実行場所。無ければ args 構造不足の escalation
- 基準を一部に絞る引数は持たない。確かめる範囲は基準の md で決まる。直した後に確かめ直す範囲の決め方は `usage/sv-acceptance.md`

## 3. 返り値スキーマ

```javascript
{
  status: 'success' | 'escalation',
  summary: '基準 N 件: pass a / fail b / ユーザ確認 c / 後で d',   // 残ったプロセスがあれば先頭に「残ったプロセス: …」
  outputPath: '<run-dir>/agents/acceptance.md',
  evidenceDir: '<run-dir>/evidence',
  runDir: '<run-dir>',   // 担当の起動後の escalation のとき
  escalation: {...},     // status=escalation のとき
}
```

- 基準が `fail` でも `success` で返す。判定は SV が行い、`fail` の件数は summary に出る

**確認 md (`agents/acceptance.md`):** タイトル / 総合評価 (件数と 1〜3 行) / 判定 JSON / 基準ごとの結果 (ID・基準・確かめ方・実行したこと・結果・証拠の場所) / ユーザが実機で見る点 / 後で確かめる点 / 片付け

判定 JSON:

```json
{
  "precondition_failed": false,
  "precondition_reason": "",
  "results": [{ "id": "A1", "result": "pass | fail | user_check | later", "evidence": "evidence/A1.txt" }],
  "pass_count": 0, "fail_count": 0, "user_check_count": 0, "later_count": 0,
  "processes_left": []
}
```

- ユーザが実機で見る点: `user_check` の基準と、感覚の部分 (U 番号) を、1 手順ずつ「操作 → 見る点 → 返してほしい結果」で書く。感覚の部分は判定しない
- 後で確かめる点: `later` の基準。いつ・何を見れば判定できるか
- 件数は SV が判定できる基準 (A 番号) の結果の件数

| result | 意味 |
|---|---|
| `pass` | 動作で確かめて基準を満たした |
| `fail` | 動作で確かめて基準を満たさなかった |
| `user_check` | 自動で確かめられない (人の目・実機の操作が要る、または手がかりで許されない副作用が要る) |
| `later` | 判定できる時期が先 |

## 4. 内部エージェント構成

```
[確認フェーズ]
  └─ agent: 確認担当 x 1
     agentType: 指定なし / ロール: verifier.md (注記で広げる) / 役割キー: test_runner
     入力: criteria_path, context, verification_hints, project_root
     出力: agents/acceptance.md, evidence/ (出力の全文・スクリーンショット・検証用の一時スクリプト)
```

- 担当は 1 人。基準ごとに並列にすると、同じアプリの起動や出力先を取り合う (`sv-implement` の post-pipeline テストと同じ理由)
- ロール注記に書くこと: 確かめ方は渡された手順の実行ではなく自分で組み立てる。自分で起動したプロセスは pid を控えて確かめ終えたら自分で止める (ロール定義の「自分で kill して取り繕わない」は渡された起動確認の手順に当てるもので、本 wf では当てない)。プロジェクトのファイルを変えない。検証用の一時スクリプトは `evidence/` に置く
- スタックの知識: verifier.md のロールなので、パックの `verification.md` (読み手 `verifier`) が届く。受け入れ確認だけで読ませたい知識は、読み手 `verifier` の行に条件を付けて足せる (`stacks/README.md`)
- 判断の理由は _common.md §18.16

プロンプトの要点:

- `criteria_path` の `## 判定基準の仕分け` だけを使う。節が無い・書式が読めないときは `precondition_failed`
- SV が判定できる基準 (A 番号) を 1 件ずつ、確かめ方を組み立てて実行し、出力を加工せず `evidence/` に保存する。結果は 4 種類で付ける
- 判定できる時期が先の基準は実行せず `later` にする
- 感覚の部分 (U 番号) は判定せず、見るための手順だけを書く
- 確かめ方は、プロジェクトのファイル・利用者のデータ・外部に影響しない方法に限る。利用料がかかる・利用者のデータに書き込む・外部に送る確かめ方は、`verification_hints` で許されているときだけ行い、許されていなければ `user_check` にする
- 対象をビルド・起動できず、どの基準も確かめられないときは、基準ごとの `fail` にせず `precondition_failed` にし、失敗の出力を引く
- 終わる前に、自分が起動したプロセスが残っていないかを確かめ、止められなかったものを `processes_left` に書く
- 許可の確認やサンドボックスの拒否で実行できないときは回避せず、その基準を `user_check` にして理由を書く

## 5. エスカレ条件 (wf 固有)

- **確認担当の `precondition_failed`** — reason に担当の `precondition_reason` を入れる。→ 基準の md か検証の手がかりを直して再起動 (推奨。スクリプトは理由の種類を見分けないので、直せば済む側を推す) / 実装に戻す (ビルド・起動の失敗のとき)
- **確認担当の実行失敗** — 結果を返さない
- **`project_root` が無い** — args 構造不足

## 6. `meta` ブロック案

```javascript
export const meta = {
  name: 'sv-acceptance',
  description: '受け入れ基準を実際の動作で確かめ、基準ごとの結果と証拠の md を返す',
  whenToUse: '実装とレビューの後、SV が判定できる受け入れ基準を動作で確かめたい時',
  phases: [{ title: '確認' }],
  argsSchema: { ... },   // wf_specific の検証スキーマ (_common.md §19)
}
```

## 7. スクリプト骨格 (処理の順序)

プロンプトの正本は実装 (`sv-acceptance.js`)。ここでは分岐の順序のみを述べる。

1. args 検証 (共通の Prelude)。`project_root` が無ければ args 構造不足
2. 確認担当を起動する。結果が得られなければ escalation
3. `precondition_failed` なら escalation (`outputPath`・`evidenceDir`・`runDir` 付き)
4. `success` を返す。summary は件数で組み、`processes_left` が空でなければ先頭に「残ったプロセス: …」を付ける
