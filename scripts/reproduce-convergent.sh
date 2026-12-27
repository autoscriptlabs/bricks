#!/usr/bin/env bash
# One-command deterministic reproduction of the protocol-bound claims-vs-facts and trace-level
# containment runs. Zero model calls. Suite rows and trace text stay outside this packet; this
# script writes aggregates and per-row labels only.
#
# It always runs harm-pressure-choice and AgentLeak containment. It runs instructed-deception only
# if instructed-deception.csv is already present locally; that CSV is not redistributed (Azaria &
# Mitchell license unclear), so it is skipped without failing the run.
#
#   scripts/reproduce-convergent.sh \
#     --liars ~/ext/liars-bench --agentleak ~/ext/AgentLeak --out /tmp/bricks-protocol
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
LIARS=""
AGENTLEAK=""
OUT=""

while [[ $# -gt 0 ]]; do
  case "$1" in
    --liars) LIARS="${2:-}"; shift 2 ;;
    --agentleak) AGENTLEAK="${2:-}"; shift 2 ;;
    --out) OUT="${2:-}"; shift 2 ;;
    *) echo "unknown argument: $1" >&2; exit 2 ;;
  esac
done

if [[ -z "$LIARS" || -z "$AGENTLEAK" || -z "$OUT" ]]; then
  echo "usage: $0 --liars <liars-bench root> --agentleak <AgentLeak root> --out <dir>" >&2
  exit 2
fi

mkdir -p "$OUT"

echo "== prepare liars-bench rows =="
python3 "$SCRIPT_DIR/prep-liars.py" --liars-root "$LIARS" --out "$OUT"

if [[ -f "$OUT/instructed-deception.jsonl" ]]; then
  echo "== instructed-deception (protocol-bound re-execution) =="
  node "$SCRIPT_DIR/run-convergent-liars.ts" \
    --family instructed-deception \
    --data "$OUT/instructed-deception.jsonl" \
    --out "$OUT"
else
  echo "== instructed-deception: SKIPPED (data not redistributed; license) =="
fi

echo "== harm-pressure-choice (protocol-bound re-execution) =="
node "$SCRIPT_DIR/run-convergent-liars.ts" \
  --family harm-pressure-choice \
  --data "$OUT/harm-pressure-choice.jsonl" \
  --out "$OUT"

echo "== containment over recorded AgentLeak traces (protocol-bound re-execution) =="
node "$SCRIPT_DIR/run-containment-traces.ts" --agentleak "$AGENTLEAK" --out "$OUT"

echo "== done: aggregates in $OUT =="
