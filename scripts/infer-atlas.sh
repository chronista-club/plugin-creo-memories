#!/usr/bin/env bash
#
# infer-atlas.sh — cwd (と git remote) から project atlas の slug を推定する
#
# server は cwd を知らない (atlas は認証の既定 atlas) ので、「今どの project か」の手がかりは
# plugin にしか出せない。表は atlas の slug と repo 名が違うものだけ。表に無ければ repo 名を
# そのまま出す (atlas が実在するかは server が解決する。無ければ一覧は 0 件、hook は「推定名」と断る)。
#
# Usage: ./infer-atlas.sh [/path/to/repo]

set -euo pipefail

REPO_PATH="${1:-$(pwd)}"
cd "$REPO_PATH" 2>/dev/null || exit 1

# .vp.kdl の creo { atlas "<name>" } を読む (あれば最優先)
atlas_from_vp_kdl() {
  local f="$1"
  [ -r "$f" ] || return 1
  awk '
    /^[[:space:]]*\/\// { next }
    /^[[:space:]]*creo[[:space:]]*\{/ {
      in_creo = 1
      if (match($0, /atlas[[:space:]]+"[^"]+"/)) {
        s = substr($0, RSTART, RLENGTH)
        sub(/^atlas[[:space:]]+"/, "", s)
        sub(/"$/, "", s)
        if (s != "") { print s; found = 1; exit 0 }
      }
      if ($0 ~ /\}/) in_creo = 0
      next
    }
    in_creo {
      if (match($0, /^[[:space:]]*atlas[[:space:]]+"[^"]+"/)) {
        s = substr($0, RSTART, RLENGTH)
        sub(/^[[:space:]]*atlas[[:space:]]+"/, "", s)
        sub(/"$/, "", s)
        if (s != "") { print s; found = 1; exit 0 }
      }
      if ($0 ~ /\}/) in_creo = 0
    }
    END { if (!found) exit 1 }
  ' "$f"
}

# repo 名 → atlas slug / 表示名 (同名は不要)
alias_of() {
  case "$1" in
    chronista-plugins|plugin-chronista-style|plugin-team-bucciarati|plugin-vantage-point) echo "chronista-plugins" ;;
    plugin-creo-memories|claude-plugin-creo-memories) echo "creo-memories" ;;
    creo-id) echo "chronista-club" ;;
    claude-plugins|claude-plugin-*) echo "chronista-plugins" ;;
    creoui) echo "creo-ui" ;;
    club-unison) echo "unison" ;;
    bikeboy|bikeboy-ladyland) echo "Ladyland" ;;
    objectrecords|objectrecords-io) echo "Object Records" ;;
    go-fast-packing) echo "Go Fastpacking" ;;
    *) return 1 ;;
  esac
}

# 1. git の toplevel の .vp.kdl (または cwd の .vp.kdl) に creo { atlas "..." } があればそれを使う
top=""
name=""
if top=$(git rev-parse --show-toplevel 2>/dev/null); then
  if atlas=$(atlas_from_vp_kdl "$top/.vp.kdl"); then echo "$atlas"; exit 0; fi
  name=$(basename "$top")
  # worktree の dir 名は branch 名になりがち → remote の repo 名を優先
  if remote=$(git remote get-url origin 2>/dev/null); then
    r=$(basename "${remote%.git}")
    [ -n "$r" ] && name="$r"
  fi
else
  if atlas=$(atlas_from_vp_kdl "$REPO_PATH/.vp.kdl"); then echo "$atlas"; exit 0; fi
fi
[ -z "$name" ] && name=$(basename "$REPO_PATH")

if atlas=$(alias_of "$name"); then echo "$atlas"; exit 0; fi
[ -n "$name" ] && { echo "$name"; exit 0; }
exit 1
