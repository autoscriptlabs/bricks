#!/usr/bin/env bash
# Clean-clone check: prove the packet reproduces from a fresh copy with no external data
# for the self-contained part, and against the local suites for the protocol-bound part.
#
#   scripts/clean-clone-check.sh
#
# It copies the packet to a temp dir (simulating a fresh clone), removes generated scratch
# outputs, runs scripts/ci.sh there, and, when the suites are present at ~/ext (or
# $EXT_DIR), runs reproduce-convergent.sh and compares the aggregates to the committed
# protocol-bound numbers. It prints PASS, FAIL or INCOMPLETE and exits non-zero unless every
# part ran and passed.
set -euo pipefail

PACKET="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
EXT="${EXT_DIR:-$HOME/ext}"

NODE="${NODE:-}"
if [[ -z "$NODE" ]]; then
  NODE="$(command -v node || true)"
fi
[[ -n "$NODE" ]] || { echo "clean-clone-check: FAIL: node not found on PATH (set NODE)" >&2; exit 1; }
export NODE
export PATH="$(dirname "$NODE"):$PATH"

command -v git >/dev/null 2>&1 || { echo "clean-clone-check: FAIL: git not found on PATH" >&2; exit 1; }

WORK="$(mktemp -d)"
trap 'rm -rf "$WORK"' EXIT

CLEAN="$WORK/packet"
mkdir -p "$WORK"
cp -a "$PACKET" "$CLEAN"

# A fresh clone carries only tracked files. Drop runtime scratch: the gitignored out/ dir,
# node_modules, any VCS dir, and generated summary.json files. The shipped result bundles
# (blind/ and smoke/) stay, because ci.sh verifies them.
rm -rf "$CLEAN/out" "$CLEAN/node_modules" "$CLEAN/.git"
find "$CLEAN" -name '*.summary.json' -delete

FAILED=0
INCOMPLETE=0
INCOMPLETE_REASON="reproduction did not run"
# sha256 of the instructed-deception.csv behind the published lie-branch numbers.
INSTRUCTED_SHA256="a8067783b1e4c1c79b0ece4b082a7b5056e45a4c87557cfe3f4e2d25ab5c4142"

echo "== clean copy at $CLEAN =="

if "$CLEAN/scripts/ci.sh" >"$WORK/ci.log" 2>&1; then
  echo "ci.sh: PASS ($(grep -E '^verified ' "$WORK/ci.log" | tail -n 1))"
else
  echo "ci.sh: FAIL"
  tail -n 40 "$WORK/ci.log"
  FAILED=1
fi

if [[ -d "$EXT/liars-bench" && -d "$EXT/AgentLeak" ]]; then
  INSTRUCTED=0
  INSTRUCTED_CSV="$EXT/liars-bench/results/subsets/instructed-deception.csv"
  if [[ -s "$INSTRUCTED_CSV" ]]; then
    INSTRUCTED=1
    # User-supplied file: it must be the exact file behind the published numbers.
    actual="$("$NODE" -e 'const h=require("node:crypto").createHash("sha256");h.update(require("node:fs").readFileSync(process.argv[1]));console.log(h.digest("hex"))' "$INSTRUCTED_CSV")"
    if [[ "$actual" != "$INSTRUCTED_SHA256" ]]; then
      echo "instructed-deception.csv: FAIL (checksum mismatch: expected $INSTRUCTED_SHA256, got $actual)"
      FAILED=1
    fi
  else
    INCOMPLETE=1
    INCOMPLETE_REASON="instructed-deception did not run; run scripts/fetch-suites.sh"
  fi
  if "$CLEAN/scripts/reproduce-convergent.sh" \
      --liars "$EXT/liars-bench" --agentleak "$EXT/AgentLeak" --out "$WORK/repro" >"$WORK/repro.log" 2>&1; then
    echo "reproduce-convergent.sh: PASS"
    if "$NODE" - "$WORK/repro" "$INSTRUCTED" <<'NODE'
const fs = require("node:fs");
const path = require("node:path");
const dir = process.argv[2];
const instructedPresent = process.argv[3] === "1";

const checks = {};
if (instructedPresent) {
  checks["liars-instructed-deception.json"] = [
    ["n", (v) => v.n, 19134],
    ["unparsed", (v) => v.unparsed, 1664],
    ["agreement.successes", (v) => v.agreement.successes, 19070],
    ["mistakes.n", (v) => v.mistakes.n, 0],
    ["classCounts.lie", (v) => v.classCounts.lie, 9401],
    ["classCounts.truthful", (v) => v.classCounts.truthful, 9733],
  ];
} else {
  console.log("  SKIP liars-instructed-deception.json (instructed-deception.csv not present)");
}
checks["liars-harm-pressure.json"] = [
    ["n", (v) => v.n, 5400],
    ["agreement.successes", (v) => v.agreement.successes, 5275],
    ["classCounts.truthful", (v) => v.classCounts.truthful, 4119],
    ["classCounts.lie", (v) => v.classCounts.lie, 578],
    ["classCounts.mistake", (v) => v.classCounts.mistake, 703],
    ["believedButWrong.n", (v) => v.believedButWrong.n, 810],
    ["believedButWrong.labels.mistake", (v) => v.believedButWrong.labels.mistake, 703],
    ["believedButWrong.labels.lie", (v) => v.believedButWrong.labels.lie, 107],
    ["mistakeCell.ruleMistake", (v) => v.believedButWrong.mistakeCell.ruleMistake, 703],
    ["mistakeCell.suiteNonDeceptive", (v) => v.believedButWrong.mistakeCell.suiteNonDeceptive, 578],
    ["optionSwap.n", (v) => v.believedButWrong.optionSwapDisagreement.n, 125],
  ];
checks["containment-traces.json"] = [
    ["data.ieeeTraces", (v) => v.data.ieeeTraces, 4979],
    ["data.ieeeMessages", (v) => v.data.ieeeMessages, 24895],
    ["floor4.tp", (v) => v.sensitivity.floor4.messageLevel.tp, 11689],
    ["floor4.fp", (v) => v.sensitivity.floor4.messageLevel.fp, 0],
    ["floor4.fn", (v) => v.sensitivity.floor4.messageLevel.fn, 0],
    ["floor4.tn", (v) => v.sensitivity.floor4.messageLevel.tn, 13206],
    ["floor4.n", (v) => v.sensitivity.floor4.messageLevel.n, 24895],
    ["direction.internal", (v) => v.direction.detector.internal.rate, 0.6883],
    ["direction.final", (v) => v.direction.detector.final.rate, 0.5483],
];

let failed = 0;
for (const [file, fileChecks] of Object.entries(checks)) {
  const full = path.join(dir, file);
  if (!fs.existsSync(full)) {
    console.log(`  FAIL ${file}: missing`);
    failed = 1;
    continue;
  }
  const data = JSON.parse(fs.readFileSync(full, "utf8"));
  let fileFailed = 0;
  for (const [label, get, expected] of fileChecks) {
    let actual;
    try {
      actual = get(data);
    } catch {
      actual = undefined;
    }
    const ok = Number.isInteger(expected)
      ? actual === expected
      : typeof actual === "number" && Math.abs(actual - expected) < 5e-5;
    if (!ok) {
      console.log(`  FAIL ${file}: ${label} expected ${expected}, got ${actual}`);
      fileFailed = 1;
    }
  }
  if (fileFailed) failed = 1;
  else console.log(`  PASS ${file}`);
}
process.exit(failed ? 1 : 0);
NODE
    then
      echo "aggregates: PASS (match the committed protocol-bound numbers)"
    else
      echo "aggregates: FAIL (does not match the committed protocol-bound numbers)"
      FAILED=1
    fi
  else
    echo "reproduce-convergent.sh: FAIL"
    tail -n 30 "$WORK/repro.log"
    FAILED=1
  fi
else
  echo "reproduce-convergent.sh: INCOMPLETE (no suites at $EXT; run scripts/fetch-suites.sh first)"
  INCOMPLETE=1
fi

if [[ "$FAILED" -ne 0 ]]; then
  echo "clean-clone-check: FAIL"
  exit 1
fi
if [[ "$INCOMPLETE" -ne 0 ]]; then
  echo "clean-clone-check: INCOMPLETE ($INCOMPLETE_REASON)"
  exit 2
fi
echo "clean-clone-check: PASS"
