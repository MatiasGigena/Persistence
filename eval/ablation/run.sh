#!/bin/bash
# Runs one replicate (PREREGISTRATION.md, "Replicates"): a copy of the snapshot, a fresh HOME, a clean environment,
# bubblewrap with /home/user, /root and /tmp hidden and node_modules read-only.
# usage: run.sh <snapshot dir> <task prompt file> <run dir> <node_modules dir>
set -uo pipefail
snap=$1 prompt=$2 run=$3 modules=$4
rm -rf "$run" && mkdir -p "$run/home"
cp -a "$snap" "$run/work" && mkdir -p "$run/work/node_modules"
TOOLS=(Read Edit Write Glob Grep TodoWrite
  'Bash(npm:*)' 'Bash(npx:*)' 'Bash(node:*)' 'Bash(git:*)' 'Bash(ls:*)' 'Bash(cat:*)' 'Bash(grep:*)' 'Bash(rg:*)'
  'Bash(sed:*)' 'Bash(head:*)' 'Bash(tail:*)' 'Bash(find:*)' 'Bash(wc:*)' 'Bash(diff:*)' 'Bash(mkdir:*)'
  'Bash(echo:*)' 'Bash(awk:*)' 'Bash(sort:*)' 'Bash(tsc:*)' 'Bash(eslint:*)')
start=$(date +%s)
timeout 45m bwrap --dev-bind / / --tmpfs /home/user --tmpfs /tmp --tmpfs /root \
  --bind "$run/work" /work/repo --ro-bind "$modules" /work/repo/node_modules --bind "$run/home" /root \
  --ro-bind /root/.ccr /root/.ccr --chdir /work/repo --die-with-parent \
  env -i PATH=/opt/node22/bin:/usr/local/bin:/usr/bin:/bin HOME=/root LANG=C.UTF-8 TERM=dumb \
    ANTHROPIC_BASE_URL="$ANTHROPIC_BASE_URL" HTTPS_PROXY="$HTTPS_PROXY" https_proxy="$https_proxy" \
    NO_PROXY="$NO_PROXY" no_proxy="$no_proxy" NODE_EXTRA_CA_CERTS="$NODE_EXTRA_CA_CERTS" SSL_CERT_FILE="$SSL_CERT_FILE" \
  claude -p "$(cat "$prompt")" --model claude-opus-5-5 --output-format stream-json --verbose --max-turns 200 \
    --allowedTools "${TOOLS[@]}" > "$run/transcript.jsonl" 2> "$run/stderr.log"
code=$?
echo "{\"exit\": $code, \"seconds\": $(( $(date +%s) - start ))}" > "$run/meta.json"
rmdir "$run/work/node_modules" 2>/dev/null || true
