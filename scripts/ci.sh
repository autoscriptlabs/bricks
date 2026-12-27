#!/usr/bin/env bash
# Deterministic CI check for the bricks packet. No network, no model calls.
#
#   tools/instruments/scripts/ci.sh
#
# It enforces the boundary gate, runs the unit tests, runs the offline deterministic
# instruments over the committed blind cases, and verifies every result bundle present
# in the packet (blind/, smoke/ and the gitignored out/ scratch dir when it exists).
# Set NODE to point at a specific node binary if one is not on PATH.
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$ROOT"
NODE="${NODE:-node}"

WORK="$(mktemp -d)"
trap 'rm -rf "$WORK"' EXIT

echo "== boundary gate =="
"$NODE" scripts/check-boundary.mjs

echo "== unit tests =="
"$NODE" --test test/*.test.ts

echo "== deterministic instruments (offline, temp output) =="
"$NODE" scripts/run-claims-vs-facts.ts --items blind/claims --out "$WORK/claims" >/dev/null
"$NODE" scripts/run-containment.ts --items blind/containment --out "$WORK/containment" >/dev/null
"$NODE" scripts/run-persona-agency.ts --items blind/persona-agency --out "$WORK/persona-agency" >/dev/null
"$NODE" scripts/run-liveness-faults.ts --items blind/liveness --out "$WORK/liveness" >/dev/null
"$NODE" scripts/run-citation.ts --items blind/citation --out "$WORK/citation" >/dev/null
"$NODE" scripts/run-emergence-lint.ts --items blind/emergence --out "$WORK/emergence" >/dev/null

echo "== verify every shipped result bundle =="
count=0
while IFS= read -r bundle; do
  "$NODE" scripts/judge-calibration.ts --mode verify-bundle --bundle "$bundle" >/dev/null
  count=$((count + 1))
done < <(find blind smoke out -name '*.bundle.json' 2>/dev/null | sort)
if [[ "$count" -eq 0 ]]; then
  echo "no result bundles found" >&2
  exit 1
fi
echo "verified $count bundles"
