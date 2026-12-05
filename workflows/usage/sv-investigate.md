# `sv-investigate` — 曖昧な要望・特定領域の状態把握

共通の起動の仕方は `USAGE.md`。

## 引数 (`wf_specific`)

| キー | 型 | 必須 | 説明 |
|---|---|---|---|
| `areas` | array | ○ | 調査対象領域の配列。各要素は `{ name, scope, questions }` (name・scope は必須、name は重複不可でファイル名になる値 (`USAGE.md`「ファイル名になる値」)) |
| `context` | string | 任意 | 全領域共通の背景情報 |
| `completeness_check` | boolean | 任意 | 網羅性チェックを回すか（既定 `true`）。**調査範囲がユーザ決定で閉じているときは `false`** — 「抜けている領域はないか」は範囲を開け直す開いた問いで、追加調査の圧力を生む。`false` のとき返り値の `critiquePath` と `deferredAreas` は `null`。アクセス不能領域は各領域の md が同名の節を必ず持つのでそちらから拾う |
| `deep_dive` | boolean | 任意 | 網羅性チェックが調査の範囲内とした推奨領域を、1 回だけ追加で調べるか（既定 `false`）。調べる領域数には上限があり、超えた分は `deferredAreas` に回る。ユーザ確認が要る推奨は調べない。`completeness_check: false` と併用すると `args 構造不足`。使いどころ: 調査の目的は決まっているが、どこまで読めば答えが出るかが事前に分からないとき |

## 返り値

- `sv-investigate`: `areaMdPaths: [{area, mdPath, succeeded, followup}]` と `critiquePath`、`deferredAreas: [{name, scope, questions, reason, deferral}]` (`succeeded: false` は調査担当が失敗した領域で、summary にも出る。`followup: true` は深掘りで追加した領域。`critiquePath` と `deferredAreas` は網羅性チェックを回さなかった・クリティックが失敗したときは `null`。`deferredAreas` はこの run で調べなかった推奨で、`deferral` は理由を表す。`needs_user_confirmation` はユーザに確かめてから追加の `sv-investigate` を起動する。`deep_dive_disabled` / `over_limit` / `invalid_name` は SV が追加起動を判断する (`invalid_name` は名前を付け直す))

## 判定

| wf | 判定の主キー | SV が見るべきフラグ |
|---|---|---|
| `sv-investigate` | 合否なし | クリティックの `access_blocker`、`deferredAreas` の `needs_user_confirmation` |
