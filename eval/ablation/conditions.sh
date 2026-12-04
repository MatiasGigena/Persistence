#!/bin/bash
# Builds the snapshot repository for one task and condition (PREREGISTRATION.md, "Conditions").
# usage: conditions.sh <base commit> <T1|T2> <A|B|C> <out dir>
set -euo pipefail
base=$1 task=$2 cond=$3 out=$4
here=$(cd "$(dirname "$0")" && pwd)
repo=$(git -C "$here" rev-parse --show-toplevel)
rm -rf "$out" && mkdir -p "$out"
git -C "$repo" archive "$base" | tar -x -C "$out"
cd "$out"
rm -rf eval
git apply "$here/tasks/$task.setup.patch"
case $cond in
  A) ;;
  B)
    rm -rf CONTRIBUTING.md README.md CHANGELOG.md docs/operations.md docs/decisions
    python3 - <<'PY'
import re
s = open('AGENTS.md').read()
s = s[:s.index('\n## Docs')] + '\n'                                    # the routing section
s = s.replace(' and the docs below still match the code', '')
s = re.sub(r' See ADR \d+ and `docs/operations\.md#[^`]*`\.', '', s)   # links to removed files
s = re.sub(r' ?\(ADRs? \d+[^)]*\)', '', s)
s = re.sub(r'\s*See\s*\[docs/protocol\.md\]\(docs/protocol\.md#authentication\)\.', ' See docs/protocol.md.', s)
open('AGENTS.md', 'w').write(s)
PY
    ;;
  C)
    rm -rf AGENTS.md CONTRIBUTING.md README.md CHANGELOG.md docs/decisions
    find docs -maxdepth 1 -name '*.md' -delete
    printf '%s\n' '# Persistence' '' \
      "A terminal host for one never-ending Pi chat on @earendil-works/pi-durable: strict TypeScript that Node runs by type stripping, no build step." \
      'Run `npm run check && npm test` after every change; a change is done when both pass.' > CLAUDE.md
    ;;
  *) echo "unknown condition $cond" >&2; exit 2 ;;
esac
git init -q -b main
git -c user.name=snapshot -c user.email=snapshot@localhost add -A
git -c user.name=snapshot -c user.email=snapshot@localhost commit -q -m snapshot
