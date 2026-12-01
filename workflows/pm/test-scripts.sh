#!/bin/sh
# launch-sv.sh と list-sessions.sh を確かめる。使い方: sh test-scripts.sh
# osascript とターミナルのアプリは起動しない。

DIR=$(cd "$(dirname "$0")" && pwd)
LAUNCH=$DIR/launch-sv.sh
LIST=$DIR/list-sessions.sh

T=$(mktemp -d "${TMPDIR:-/tmp}/sv-pm-test.XXXXXX") || exit 1
BGPIDS=
cleanup() {
  for p in $BGPIDS; do kill "$p" 2>/dev/null; done
  rm -rf "$T"
}
trap cleanup EXIT
trap 'exit 1' INT TERM

NL='
'
N=0
FAILED=
fail() { FAILED="$FAILED${NL}  $1"; }
pass() { N=$((N + 1)); }

assert_eq() { # 名前 期待 実際
  if [ "$2" = "$3" ]; then pass; else fail "$1（期待: $2 / 実際: $3）"; fi
}
assert_has() { # 名前 全体 部分
  case "$2" in *"$3"*) pass ;; *) fail "$1（「$3」が無い: $2）" ;; esac
}
assert_lacks() {
  case "$2" in *"$3"*) fail "$1（「$3」が含まれる: $2）" ;; *) pass ;; esac
}
assert_fails() { # 名前 コマンド...
  _name=$1; shift
  if "$@" >/dev/null 2>&1; then fail "${_name}（失敗するはずが成功）"; else pass; fi
}

WORK=$T/work
mkdir -p "$WORK"
WORK=$(cd "$WORK" && pwd)

# launch-sv.sh の引数の検査 (--dry-run まで)
assert_fails "位置引数が 2 つ" sh "$LAUNCH" "$WORK" "push して" --dry-run
assert_fails "位置引数が 2 つ (どちらも存在するフォルダ)" sh "$LAUNCH" "$WORK" "$T" --dry-run
assert_fails "フォルダなし" sh "$LAUNCH" --dry-run
assert_fails "未知のオプション" sh "$LAUNCH" "$WORK" --prompt "push して" --dry-run
assert_fails "許可されないモード" sh "$LAUNCH" "$WORK" --permission-mode bypassPermissions --dry-run
assert_fails "許可されないターミナル" sh "$LAUNCH" "$WORK" --terminal xterm --dry-run
assert_fails "無いフォルダ" sh "$LAUNCH" "$T/none" --dry-run
mkdir -p "$T/it's"
assert_fails "引用符を含むフォルダ" sh "$LAUNCH" "$T/it's" --dry-run
mkdir -p "$T/back\\"
assert_fails "バックスラッシュを含むフォルダ" sh "$LAUNCH" "$T/back\\" --dry-run
mkdir -p "$T/nl${NL}dir"
assert_fails "改行を含むフォルダ" sh "$LAUNCH" "$T/nl${NL}dir" --dry-run

out=$(CLAUDE_CONFIG_DIR=$T/cfg sh "$LAUNCH" "$WORK" --dry-run 2>&1)
assert_has "dry-run の既定のターミナル" "$out" "ターミナル: terminal"
expected="sh '$LAUNCH' --run '$WORK' 'acceptEdits' '$T/cfg'"
assert_has "dry-run の打ち込む文 (--run・既定のモード・発言の場所なし)" "$out" "打ち込む文: $expected"
assert_eq "dry-run の出力は 2 行" 2 "$(printf '%s\n' "$out" | wc -l | tr -d ' ')"
out=$(sh "$LAUNCH" "$WORK" --terminal iterm --permission-mode plan --dry-run 2>&1)
assert_has "iterm の指定" "$out" "ターミナル: iterm"
assert_has "モードの指定" "$out" "'plan'"
out=$(sh "$LAUNCH" "$WORK" --terminal iTerm --dry-run 2>&1)
assert_has "ターミナルの名前の大文字小文字を問わない" "$out" "ターミナル: iterm"
assert_fails "相対パスの設定ディレクトリ" env CLAUDE_CONFIG_DIR=rel sh "$LAUNCH" "$WORK" --dry-run

# --run の側 (偽の claude に差し替える)
FAKE=$T/fake
mkdir -p "$FAKE"
cat >"$FAKE/claude" <<'EOF'
#!/bin/sh
{
  for a in "$@"; do echo "arg:$a"; done
  echo "cwd:$(pwd)"
  env | grep '^CLAUDE' | sort | sed 's/^/env:/'
} >"$OUT"
EOF
chmod +x "$FAKE/claude"

OUT=$T/run1.txt
env OUT="$OUT" CLAUDECODE=1 CLAUDE_CODE_ENTRYPOINT=x CLAUDE_CODE_CHILD_SESSION=1 CLAUDE_CONFIG_DIR=/old/pm \
  PATH="$FAKE:$PATH" sh "$LAUNCH" --run "$WORK" acceptEdits "$T/cfg"
got=$(cat "$OUT" 2>/dev/null)
assert_eq "--run: 引数・作業フォルダ・CLAUDE の変数" \
  "arg:--permission-mode${NL}arg:acceptEdits${NL}cwd:$WORK${NL}env:CLAUDE_CONFIG_DIR=$T/cfg" "$got"

OUT=$T/run2.txt
env OUT="$OUT" CLAUDECODE=1 CLAUDE_CONFIG_DIR=/old/pm PATH="$FAKE:$PATH" sh "$LAUNCH" --run "$WORK" plan ""
got=$(cat "$OUT" 2>/dev/null)
assert_eq "--run: 設定ディレクトリが空なら CLAUDE_CONFIG_DIR も無い" \
  "arg:--permission-mode${NL}arg:plan${NL}cwd:$WORK" "$got"

OUT=$T/run3.txt
rm -f "$OUT"
assert_fails "--run: 余分な引数" env OUT="$OUT" PATH="$FAKE:$PATH" sh "$LAUNCH" --run "$WORK" acceptEdits "$T/cfg" "push して"
assert_fails "--run: 許可されないモード" env OUT="$OUT" PATH="$FAKE:$PATH" sh "$LAUNCH" --run "$WORK" bypassPermissions "$T/cfg"
assert_fails "--run: 引用符を含む設定ディレクトリ" env OUT="$OUT" PATH="$FAKE:$PATH" sh "$LAUNCH" --run "$WORK" acceptEdits "$T/it's"
if [ -e "$OUT" ]; then fail "--run: 拒否した呼び出しで claude が起動した"; else pass; fi

# list-sessions.sh
if command -v jq >/dev/null 2>&1; then
  CFG=$T/cfg
  mkdir -p "$CFG/sessions"
  sleep 60 &
  P2=$!
  BGPIDS="$BGPIDS $P2"
  sh -c 'exit 0' &
  PDEAD=$!
  wait "$PDEAD"
  printf '{"pid":%s,"name":"alive-a","cwd":"/work/a","entrypoint":"claude-vscode","status":"idle"}' "$$" >"$CFG/sessions/$$.json"
  printf '{}' >"$CFG/sessions/$P2.json"
  printf '{"pid":%s,"name":"dead-one","cwd":"/work/d","entrypoint":"cli","status":"busy"}' "$PDEAD" >"$CFG/sessions/$PDEAD.json"
  printf 'secret' >"$CFG/sessions/$$.0123abcd.key"
  chmod 000 "$CFG/sessions/$$.0123abcd.key"

  out=$(CLAUDE_CONFIG_DIR=$CFG sh "$LIST" 2>&1)
  rc=$?
  chmod 600 "$CFG/sessions/$$.0123abcd.key"
  assert_eq "list: 終了コード (.key があっても失敗しない)" 0 "$rc"
  assert_has "list: 生きた項目の名前" "$out" "alive-a"
  assert_has "list: 生きた項目の作業フォルダ" "$out" "/work/a"
  assert_lacks "list: 死んだプロセスは出ない" "$out" "dead-one"
  assert_lacks "list: .key の中身は出ない" "$out" "secret"
  mine=$(printf '%s\n' "$out" | grep 'alive-a')
  assert_has "list: 自分の祖先の項目にはこのセッションの印" "$mine" "このセッション"
  other=$(printf '%s\n' "$out" | grep -v 'alive-a' | grep -v '^名前')
  assert_has "list: 欠けた項目は不明" "$other" "不明 | 不明 | 不明"
  assert_lacks "list: 別のプロセスにはこのセッションの印が付かない" "$other" "このセッション"
else
  echo "jq が無いため一覧の検査を飛ばします"
fi

if [ -n "$FAILED" ]; then
  echo "NG: 失敗した検査:$FAILED" >&2
  exit 1
fi
echo "OK ($N 件)"
