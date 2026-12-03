#!/bin/sh
# 開いている Claude Code セッションの一覧 (厳密さは求めない。取れない項目は「不明」)。
# 使い方: sh list-sessions.sh

UNKNOWN=不明
MAX_DEPTH=40

if ! command -v jq >/dev/null 2>&1; then
  echo "jq が無いため一覧を出せません。SV にしたいセッションの名前が分からないときは、ユーザにそのセッションで、PM 体制にしたいことと PM のセッションの名前を伝えてもらってください (例: 「PM 体制にする。PM は <PM の名前>」)。"
  exit 1
fi

DIR=${CLAUDE_CONFIG_DIR:-$HOME/.claude}/sessions

clean() { printf '%s' "$1" | tr '\t\r\n' '   '; }

ANCESTORS=" "
p=$$
i=0
while [ "$i" -lt "$MAX_DEPTH" ] && [ -n "$p" ] && [ "$p" -gt 1 ] 2>/dev/null; do
  ANCESTORS="$ANCESTORS$p "
  p=$(ps -o ppid= -p "$p" 2>/dev/null | tr -d ' ')
  i=$((i + 1))
done

[ -d "$DIR" ] || { echo "セッションの記録が見つかりません: $DIR"; exit 0; }

echo "名前 | 宛先 | 作業フォルダ | 起動元 | 起動時刻 | 許可モード | 状態"
for f in "$DIR"/*.json; do
  [ -e "$f" ] || continue
  b=$(basename "$f" .json)
  case "$b" in ''|*[!0-9]*) continue ;; esac
  kill -0 "$b" 2>/dev/null || continue

  fields=$(jq -r '
    def s: if type == "string" and . != "" then . else "'"$UNKNOWN"'" end;
    [(.name | s), (.cwd | s), (.entrypoint | s), (.status | s),
     (.messagingSocketPath | if type == "string" and . != "" then "uds:" + . else "'"$UNKNOWN"'" end)] | @tsv' "$f" 2>/dev/null) \
    || fields=
  if [ -z "$fields" ]; then
    fields=$(printf '%s\t%s\t%s\t%s\t%s' "$UNKNOWN" "$UNKNOWN" "$UNKNOWN" "$UNKNOWN" "$UNKNOWN")
  fi
  name=$(printf '%s' "$fields" | cut -f1)
  cwd=$(printf '%s' "$fields" | cut -f2)
  entry=$(printf '%s' "$fields" | cut -f3)
  status=$(printf '%s' "$fields" | cut -f4)
  addr=$(printf '%s' "$fields" | cut -f5)

  cmd=$(ps -o command= -p "$b" 2>/dev/null)
  if [ -z "$cmd" ]; then
    mode=$UNKNOWN
  else
    mode=$(printf '%s' "$cmd" | sed -n 's/.*--permission-mode[ =]\([A-Za-z]*\).*/\1/p')
    [ -n "$mode" ] || mode=指定なし
  fi

  started=$(ps -o lstart= -p "$b" 2>/dev/null | sed 's/  */ /g; s/^ //; s/ $//')
  [ -n "$started" ] || started=$UNKNOWN

  term=$(ps eww -o command= -p "$b" 2>/dev/null | sed -n 's/.* TERM_PROGRAM=\([^ ]*\).*/\1/p')
  if [ "$entry" = cli ] && [ -n "$term" ]; then entry="$entry ($term)"; fi

  mark=
  case "$ANCESTORS" in *" $b "*) mark=" | このセッション" ;; esac

  printf '%s | %s | %s | %s | %s | %s | %s%s\n' \
    "$(clean "$name")" "$(clean "$addr")" "$(clean "$cwd")" "$(clean "$entry")" "$(clean "$started")" "$mode" "$(clean "$status")" "$mark"
done
