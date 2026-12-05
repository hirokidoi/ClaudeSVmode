# `sv-discuss` — 立場を分けた議論

共通の起動の仕方は `USAGE.md`。

すでにある問い・選択肢を、立場を分けた論者に議論させる。`sv-explore-approach` が案を出すのに対し、こちらは論者が互いの発言を読んで反論・譲歩・修正する。決めるのは SV とユーザ。

## 引数 (`wf_specific`)

| キー | 型 | 必須 | 説明 |
|---|---|---|---|
| `question` | string | ○ | 議論する問い |
| `options` | array | 任意 | 選択肢の文字列の配列。空配列は省略と同じ |
| `stances` | array | 任意 | 論者の立場 `[{ name, position }]` (どちらも必須。name は重複不可でファイル名になる値 (`USAGE.md`「ファイル名になる値」)) |
| `mode` | enum | ○ | `'present'` (判断材料を並べ、結論は出さない) \| `'consensus'` (結論まで詰める)。既定は無く、省略は args 構造不足 |
| `format` | enum | 任意 | `'sequential'` (既定。論者が 1 人ずつ順に、直前までの発言を読んで書く。所要時間は人数に比例して延びる) \| `'parallel'` (並行ラウンド制。ラウンド内の論者は並行して書き、反論は次のラウンドで行う) |
| `max_rounds` | number | 任意 | 議論のラウンドの上限 (初めの主張は数えない)。既定値と上限は wf の定数。超えると args 構造不足 |
| `deadline_epoch_sec` | number | 任意 | 締め切りの UNIX 時刻 (秒)。ラウンドの区切りで判定し、過ぎていれば次のラウンドに入らずまとめに移る (ラウンドの途中では切らないため、最大で 1 ラウンド分超える) |
| `context` | string | 任意 | 論者全員に共通の背景・材料 (md のパスを含めてよい) |
| `speech_rules` | string | 任意 | 論者全員に守らせる発言の形式・縛り。まとめ役にも伝わる |

- 論者の決まり方
  - `stances` があればその数・その順。数の範囲は wf の定数で、外れると args 構造不足。`options` も渡せば全員に共通の材料になる
  - `stances` が無く `options` があれば、選択肢ごとに擁護者を 1 人。選択肢が少ないときは批判役を 1 人足す。数が論者の上限を超える `options` は args 構造不足 (`stances` で絞るか選択肢を減らす)
  - どちらも無ければ、案を出す論者を複数人
- 打ち切りは周の区切りで判定する。合意 (合意モードのみ)・出尽くし・ラウンドの上限・時間の上限のうち最初に当たったものが `stopReason` になる
- 合意モードで `consensus` 以外のとき、判断メモは「未合意」の構成で、暫定の結論を含む
- 締め切りの求め方 (コピーして使う):

```sh
date -v+30M +%s   # macOS
date -d '+30 min' +%s   # GNU
```

## 返り値

- `sv-discuss`: `roundMdPaths: [{round, debater, mdPath, succeeded}]` (論者の発言の md。起動した順で、順番制では発言順。round 0 は初めの主張)、`minutesPath` (全発言を全文で並べた議事録。書記が失敗すると `null`)、`stopReason` (`consensus` / `exhausted` / `max_rounds` / `deadline`)、`roundsCompleted` (初めの主張は数えない)、`debaters: [{name, stance, active}]` (`active: false` は初めの主張に失敗して外れた論者)。判断メモは `outputPath`

## 判定

| wf | 判定の主キー | SV が見るべきフラグ |
|---|---|---|
| `sv-discuss` | 合否なし (`stopReason`) | 論者の `precondition_failed` (初めの主張)。合意モードで `stopReason` が `consensus` 以外なら、判断メモの結論は暫定 |
