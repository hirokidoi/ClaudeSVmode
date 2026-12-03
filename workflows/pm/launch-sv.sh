#!/bin/sh
# PM 体制の SV の立ち上げ。ターミナルの新しいウィンドウで claude を起動する。
# 使い方: sh launch-sv.sh <フォルダ> [--terminal terminal|iterm|tmux] [--permission-mode <モード>] [--dry-run]
# 発言を渡す経路は持たない。--run は打ち込む文の内部用で、直接は呼ばない。

SELF=$(cd "$(dirname "$0")" && pwd)/$(basename "$0")
USAGE="使い方: sh launch-sv.sh <フォルダ> [--terminal terminal|iterm|tmux] [--permission-mode <モード>] [--dry-run]"
if [ "$(uname)" = "Darwin" ]; then DEFAULT_TERMINAL=terminal; else DEFAULT_TERMINAL=tmux; fi
DEFAULT_MODE=acceptEdits
MODES="default acceptEdits plan auto"

die() { echo "launch-sv: $1" >&2; exit 2; }

# 単一引用符で囲む文に埋め込める値か (全シェルで安全な許可リスト)
check_plain() { # 名前 値
  case "$2" in *"'"*) die "$1 に ' を含められません" ;; esac
  case "$2" in *'\'*) die "$1 に \\ を含められません" ;; esac
  case "$2" in *'!'*) die "$1 に ! を含められません" ;; esac
  _a=$(printf '%s' "$2" | wc -c)
  _b=$(printf '%s' "$2" | LC_ALL=C tr -d '[:cntrl:]' | wc -c)
  [ $((_a + 0)) -eq $((_b + 0)) ] || die "$1 に改行・制御文字を含められません"
}

check_mode() {
  for _m in $MODES; do [ "$1" = "$_m" ] && return 0; done
  die "許可モードは次のいずれか: $MODES"
}

claude_var_names() { env | sed -n 's/^\(CLAUDE[A-Za-z0-9_]*\)=.*/\1/p'; }

if [ "$1" = "--run" ]; then
  [ $# -eq 4 ] || die "--run の引数は フォルダ・モード・設定ディレクトリ の 3 つだけです"
  dir=$2 mode=$3 cfg=$4
  check_plain フォルダ "$dir"
  check_plain 設定ディレクトリ "$cfg"
  check_mode "$mode"
  [ -d "$dir" ] || die "フォルダがありません: $dir"
  for n in $(claude_var_names); do unset "$n"; done
  [ -n "$cfg" ] && export CLAUDE_CONFIG_DIR="$cfg"
  cd "$dir" || die "フォルダに入れません: $dir"
  exec claude --permission-mode "$mode"
fi

terminal=$DEFAULT_TERMINAL
mode=$DEFAULT_MODE
dry=0
dir=
have_dir=0
while [ $# -gt 0 ]; do
  case "$1" in
    --terminal) [ $# -ge 2 ] || die "--terminal に値が要ります"; terminal=$2; shift 2 ;;
    --permission-mode) [ $# -ge 2 ] || die "--permission-mode に値が要ります"; mode=$2; shift 2 ;;
    --dry-run) dry=1; shift ;;
    -*) die "未知のオプション: $1" ;;
    *)
      [ $have_dir -eq 0 ] || die "位置引数はフォルダ 1 つだけです (発言は渡せません)"
      dir=$1; have_dir=1; shift ;;
  esac
done
[ $have_dir -eq 1 ] || die "$USAGE"

terminal=$(printf '%s' "$terminal" | tr '[:upper:]' '[:lower:]')
case "$terminal" in terminal|iterm|tmux) ;; *) die "--terminal は Terminal・iTerm・tmux のいずれか (大文字小文字は問わない)" ;; esac
check_mode "$mode"
check_plain フォルダ "$dir"
[ -d "$dir" ] || die "フォルダがありません: $dir"
dir=$(cd "$dir" && pwd) || die "フォルダに入れません: $dir"
check_plain フォルダ "$dir"
check_plain スクリプトのパス "$SELF"
cfg=${CLAUDE_CONFIG_DIR:-}
check_plain 設定ディレクトリ "$cfg"
case "$cfg" in ''|/*) ;; *) die "CLAUDE_CONFIG_DIR は絶対パスにしてください: $cfg" ;; esac

line="sh '$SELF' --run '$dir' '$mode' '$cfg'"
if [ "$terminal" = tmux ] && [ -n "${XDG_RUNTIME_DIR:-}" ]; then
  check_plain XDG_RUNTIME_DIR "$XDG_RUNTIME_DIR"
  line="env XDG_RUNTIME_DIR='$XDG_RUNTIME_DIR' $line"
fi

if [ $dry -eq 1 ]; then
  echo "ターミナル: $terminal"
  echo "打ち込む文: $line"
  exit 0
fi

# ターミナルのアプリと tmux のサーバが起動元の環境を丸ごと引き継ぐため、残すものだけを渡す
set -- HOME="$HOME" USER="${USER:-}" LOGNAME="${LOGNAME:-}" PATH="$PATH" LANG="${LANG:-}"

if [ "$terminal" = tmux ]; then
  command -v tmux >/dev/null 2>&1 || die "tmux がありません。tmux を入れるか、ユーザに別のターミナルで claude を起動してもらい、一覧から招いてください"
  set -- "$@" SHELL="${SHELL:-}"
  [ -n "${TMUX_TMPDIR:-}" ] && set -- "$@" TMUX_TMPDIR="$TMUX_TMPDIR"
  if [ -n "${TMUX:-}" ]; then
    set -- "$@" TMUX="$TMUX"
    pane=$(env -i "$@" tmux new-window -c "$dir" -P -F '#{pane_id}') \
      || die "tmux のウィンドウを開けませんでした"
    session=
  else
    out=$(env -i "$@" tmux new-session -d -c "$dir" -P -F '#{session_name} #{pane_id}') \
      || die "tmux のセッションを作れませんでした"
    session=${out% *} pane=${out##* }
  fi
  env -i "$@" tmux send-keys -t "$pane" -l "$line" \
    && env -i "$@" tmux send-keys -t "$pane" Enter \
    || die "tmux のペインに起動の文を打ち込めませんでした"
  if [ -z "$session" ]; then
    echo "ウィンドウを開きました (tmux): $dir"
  else
    echo "tmux のセッションを切り離して立ち上げました: $dir"
    echo "ユーザに伝えてください。つなぐには: tmux attach -t $session"
  fi
  echo "初めてのフォルダでは、信頼の確認がそのウィンドウに出ます。ユーザが押してください。"
  echo "立ち上がったら list-sessions.sh で名前と宛先を確かめてください。"
  exit 0
fi

[ "$(uname)" = "Darwin" ] || die "Terminal と iTerm は macOS だけです (ほかでは --terminal tmux)"

if [ "$terminal" = terminal ]; then
  env -i "$@" osascript - "$line" >/dev/null <<'EOF' || die "Terminal を操作できませんでした (自動操作の許可を確かめてください)"
on run argv
  tell application "Terminal"
    activate
    do script (item 1 of argv)
  end tell
end run
EOF
else
  env -i "$@" osascript - "$line" >/dev/null <<'EOF' || die "iTerm を操作できませんでした (自動操作の許可を確かめてください)"
on run argv
  tell application "iTerm"
    activate
    set w to (create window with default profile)
    tell current session of w to write text (item 1 of argv)
  end tell
end run
EOF
fi

echo "ウィンドウを開きました ($terminal): $dir"
echo "初めてのフォルダでは、信頼の確認がそのウィンドウに出ます。ユーザが押してください。"
echo "立ち上がったら list-sessions.sh で名前と宛先を確かめてください。"
