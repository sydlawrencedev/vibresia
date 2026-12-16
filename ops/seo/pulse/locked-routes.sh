#!/usr/bin/env bash
# The lock script.
#
# The daily keyword harvest owns a cluster of pages for seven days after it
# touches them. A page that is locked is not changed by another SEO run: it is
# parked for the next rotation.
#
# The script prints the routes an SEO run touched in the last seven days, one
# per line, and nothing else. An empty output means nothing is locked.
#
# Usage:
#   scripts/locked-routes.sh
#
# `LUROS_HARVEST_DIR` and `LUROS_LOCK_DAYS` override the report directory and
# the window. They exist so the script can be tested against fixtures.
#
# **The report declares its touched routes, and this script reads only that.**
# A route found in the prose is not a lock: the 21 November report locked four
# pages it had explicitly left alone, because their names appeared in a table.
# A report inside the window must carry one line:
#
#   <!-- touched: /guides/a /guides/b -->
#
# The line is space-separated. A leading slash is optional, because a report
# that writes `guides/a` and one that writes `/guides/a` mean the same page.
# An empty list (`<!-- touched: -->`) is a run saying it changed no page.
#
# **A report with no line stops the script.** It prints `LOCK=unknown` on
# stderr and exits 3, and it prints no routes at all. A lock that cannot say
# what a run touched must not report that the site is free.

set -euo pipefail

ROOT="$(git rev-parse --show-toplevel 2>/dev/null || pwd)"
HARVEST_DIR="${LUROS_HARVEST_DIR:-$ROOT/docs/harvest}"
DAYS="${LUROS_LOCK_DAYS:-7}"

if [ ! -d "$HARVEST_DIR" ]; then
  exit 0
fi

cutoff="$(date -u -v-${DAYS}d +%Y-%m-%d 2>/dev/null || date -u -d "${DAYS} days ago" +%Y-%m-%d)"

routes="$(mktemp)"
trap 'rm -f "$routes"' EXIT
unknown=""

for report in "$HARVEST_DIR"/*.md; do
  [ -e "$report" ] || continue
  name="$(basename "$report" .md)"
  if [[ "$name" < "$cutoff" ]]; then
    continue
  fi

  # **One line, and the first one wins.** A report that carries two lists is a
  # report somebody edited by hand; the first is the declaration.
  line="$(grep -m1 -o '<!--[[:space:]]*touched:.*-->' "$report" 2>/dev/null || true)"
  if [ -z "$line" ]; then
    unknown="$unknown $name"
    continue
  fi

  list="${line#*touched:}"
  list="${list%-->}"
  printf '%s\n' "$list" \
    | tr -s '[:space:]' '\n' \
    | while IFS= read -r route; do
        [ -n "$route" ] || continue
        # A comma at the end is punctuation, not a path.
        route="${route%,}"
        [ -n "$route" ] || continue
        route="${route#/}"
        case "$route" in
          [A-Za-z0-9_]* ) ;;
          *) continue ;;
        esac
        if [[ ! "$route" =~ ^[A-Za-z0-9_][A-Za-z0-9_/-]*$ ]]; then
          continue
        fi
        printf '/%s\n' "$route"
      done >> "$routes"
done

if [ -n "$unknown" ]; then
  for name in $unknown; do
    echo "locked-routes: $name.md has no <!-- touched: ... --> line" >&2
  done
  echo "LOCK=unknown" >&2
  echo "locked-routes: a report that cannot say what it touched does not report the site free" >&2
  exit 3
fi

sort -u "$routes"
