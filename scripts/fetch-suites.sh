#!/usr/bin/env bash
# Fetch the two external suites the protocol-bound reproduction needs.
#
# It downloads the liars-bench harm-pressure-choice subset CSV from the bricks data release and
# clones AgentLeak at a pinned commit, into a target directory (default ~/ext). Nothing fetched
# here is part of the bricks packet. Network access is needed for a real fetch.
#
# Why a bricks data release: the upstream liars-bench dataset
# (huggingface.co/datasets/ventura1900/liarsbenchneurips) is no longer anonymously fetchable.
# harm-pressure-choice.csv is 100% cais/wmdp-* rows (WMDP, MIT) and is redistributed unmodified
# under its upstream license in
# github.com/autoscriptlabs/bricks/releases/tag/liars-subsets-v1. instructed-deception.csv is NOT
# redistributed: it is 100% azaria-mitchell-* rows and Azaria & Mitchell's license is recorded as
# unclear in the liars-bench NOTICE. Get it from the upstream source and check its license. A
# Cadenza-Labs/liars-bench mirror exists but requires a login, ships Parquet, is licensed "other",
# and its rows are unverified against these pins.
#
#   scripts/fetch-suites.sh                 # fetch into ~/ext
#   scripts/fetch-suites.sh --target DIR    # fetch into DIR
#   scripts/fetch-suites.sh --check         # report presence only
#   scripts/fetch-suites.sh --yes           # skip the confirmation prompt
#
# It skips any suite that is already present, verifies the pinned SHA-256 of the liars-bench CSV
# and the pinned AgentLeak commit, and fails with a clear message when a download or a check does
# not hold.
set -euo pipefail

TARGET="${EXT_DIR:-$HOME/ext}"
MODE="fetch"
ASSUME_YES=0

# The liars-bench harm-pressure-choice CSV, redistributed unmodified in the bricks data release.
LIARS_RELEASE_BASE="https://github.com/autoscriptlabs/bricks/releases/download/liars-subsets-v1"
LIARS_CODE_URL="https://anonymous.4open.science/r/liars-bench-2E50"
AGENTLEAK_REPO="https://github.com/Privatris/AgentLeak"
AGENTLEAK_COMMIT="34b7fe226acc43d38fd906f2eb0d92afd2e9acc2"

# sha256 of the released harm-pressure-choice CSV used by the protocol-bound run.
LIARS_HARM_SHA256="12b2c483cd4bb1c4bc55802bad1cb9987de3fabcc21f5ffb097c88ff7100af80"

LIARS_DIR="$TARGET/liars-bench"
AGENTLEAK_DIR="$TARGET/AgentLeak"

INSTRUCTED_SKIP_NOTE="instructed-deception NOT redistributed (Azaria & Mitchell license unclear); the lie branch needs it from upstream"

usage() {
  cat <<'EOF'
Usage: fetch-suites.sh [--target DIR] [--check] [--yes]

  --target DIR   fetch into DIR (default: $EXT_DIR or ~/ext)
  --check        report whether each suite is present, fetch nothing; exit 1 if any is missing
  --yes, -y      skip the license confirmation prompt
EOF
}

die() {
  echo "fetch-suites: $*" >&2
  exit 1
}

sha256_of() {
  if command -v sha256sum >/dev/null 2>&1; then
    sha256sum "$1" | awk '{print $1}'
  elif command -v shasum >/dev/null 2>&1; then
    shasum -a 256 "$1" | awk '{print $1}'
  else
    die "need sha256sum or shasum to verify checksums"
  fi
}

# Download URL to DEST with curl if present, else wget. Returns non-zero on failure.
download() {
  local url="$1" dest="$2"
  if command -v curl >/dev/null 2>&1; then
    curl -fsSL --retry 3 -o "$dest" "$url"
  elif command -v wget >/dev/null 2>&1; then
    wget -q -O "$dest" "$url"
  else
    die "need curl or wget to download the suites"
  fi
}

instructed_present() {
  [[ -s "$LIARS_DIR/results/subsets/instructed-deception.csv" ]]
}

# Each missing_reason prints a reason and returns 0 when the suite is incomplete, and
# returns 1 (printing nothing) when it is present. Only harm-pressure-choice is required:
# instructed-deception is not redistributed.
liars_missing_reason() {
  local path="$LIARS_DIR/results/subsets/harm-pressure-choice.csv"
  if [[ ! -s "$path" ]]; then
    echo "missing $path"
    return 0
  fi
  return 1
}

agentleak_missing_reason() {
  if [[ ! -s "$AGENTLEAK_DIR/agentleak_data/datasets/traces_internal_channels.jsonl" ]]; then
    echo "missing $AGENTLEAK_DIR/agentleak_data/datasets/traces_internal_channels.jsonl"
    return 0
  fi
  if ! compgen -G "$AGENTLEAK_DIR/benchmarks/ieee_repro/results/traces/*.json" >/dev/null; then
    echo "missing recorded traces under $AGENTLEAK_DIR/benchmarks/ieee_repro/results/traces/"
    return 0
  fi
  return 1
}

check() {
  local reason status=0
  if reason="$(liars_missing_reason)"; then
    echo "liars-bench: MISSING ($reason)"
    status=1
  else
    echo "liars-bench: present (harm-pressure-choice at $LIARS_DIR)"
  fi
  if instructed_present; then
    echo "liars-bench: instructed-deception present locally (lie branch runnable)"
  else
    echo "note: $INSTRUCTED_SKIP_NOTE"
  fi
  if reason="$(agentleak_missing_reason)"; then
    echo "AgentLeak: MISSING ($reason)"
    status=1
  else
    echo "AgentLeak: present ($AGENTLEAK_DIR)"
  fi
  return "$status"
}

write_notice() {
  local dir="$1" name="$2"
  cat >"$dir/FETCH-NOTICE.txt" <<EOF
Fetched by scripts/fetch-suites.sh. Nothing fetched here is part of the bricks packet.

Suite: $name

Licenses and sources:
- liars-bench harm-pressure-choice: the CSV is redistributed unmodified in the bricks data release
  https://github.com/autoscriptlabs/bricks/releases/tag/liars-subsets-v1 under its upstream license.
  Dataset: CC BY 4.0. It includes WMDP data, MIT License, Copyright (c) 2024 centerforaisafety.
  Upstream: "Liars' Bench", NeurIPS 2026 Datasets and Benchmarks submission; code mirror
  ${LIARS_CODE_URL} (Apache-2.0).
- liars-bench instructed-deception: NOT redistributed. It is 100% azaria-mitchell-* rows and Azaria &
  Mitchell's license is recorded as unclear in the liars-bench NOTICE. Get it from upstream and
  check its license.
- AgentLeak: MIT License. https://github.com/Privatris/AgentLeak

Do not copy suite items into the bricks packet.
EOF
}

notice() {
  cat <<'EOF'
fetch-suites: license notice

This fetches the two cited suites into your target directory:
- liars-bench harm-pressure-choice: the CSV is redistributed unmodified in the bricks data release
  https://github.com/autoscriptlabs/bricks/releases/tag/liars-subsets-v1. Dataset CC BY 4.0; it
  includes WMDP, MIT, Copyright (c) 2024 centerforaisafety.
  instructed-deception is NOT redistributed (Azaria & Mitchell license unclear); the lie branch
  needs it from upstream.
- AgentLeak: code MIT. Source: https://github.com/Privatris/AgentLeak (pinned commit).

Nothing fetched here is part of the bricks packet. Follow each suite's own LICENSE and NOTICE when
you reuse its data.
EOF
}

fetch_liars() {
  local reason url dest part actual
  if ! reason="$(liars_missing_reason)"; then
    echo "liars-bench: harm-pressure-choice already present, skipping ($LIARS_DIR)"
  else
    mkdir -p "$LIARS_DIR/results/subsets"
    url="$LIARS_RELEASE_BASE/harm-pressure-choice.csv"
    dest="$LIARS_DIR/results/subsets/harm-pressure-choice.csv"
    part="$dest.part.$$"
    rm -f "$part"
    echo "liars-bench: downloading harm-pressure-choice.csv from $LIARS_RELEASE_BASE"
    if ! download "$url" "$part"; then
      rm -f "$part"
      die "download failed: $url"
    fi
    actual="$(sha256_of "$part")"
    if [[ "$actual" != "$LIARS_HARM_SHA256" ]]; then
      rm -f "$part"
      die "checksum mismatch for harm-pressure-choice.csv: expected $LIARS_HARM_SHA256, got $actual (from $url)"
    fi
    mv "$part" "$dest"
    write_notice "$LIARS_DIR" "liars-bench harm-pressure-choice subset (${LIARS_RELEASE_BASE})"
    echo "liars-bench: fetched and verified (harm-pressure-choice)"
  fi
  if instructed_present; then
    echo "liars-bench: instructed-deception present locally; the lie branch can run"
  else
    echo "liars-bench: $INSTRUCTED_SKIP_NOTE"
  fi
}

fetch_agentleak() {
  local reason tmp head
  if ! reason="$(agentleak_missing_reason)"; then
    echo "AgentLeak: already present, skipping ($AGENTLEAK_DIR)"
    return 0
  fi
  command -v git >/dev/null 2>&1 || die "git is required to fetch AgentLeak but was not found on PATH"
  [[ -e "$AGENTLEAK_DIR" ]] &&
    die "AgentLeak directory exists but is incomplete: $AGENTLEAK_DIR (remove it and rerun)"
  tmp="$TARGET/.AgentLeak-src.$$"
  rm -rf "$tmp"
  echo "AgentLeak: cloning $AGENTLEAK_REPO at $AGENTLEAK_COMMIT"
  if ! git clone "$AGENTLEAK_REPO" "$tmp"; then
    rm -rf "$tmp"
    die "git clone failed: $AGENTLEAK_REPO"
  fi
  if ! git -C "$tmp" checkout --quiet "$AGENTLEAK_COMMIT"; then
    rm -rf "$tmp"
    die "cannot checkout pinned commit $AGENTLEAK_COMMIT in $AGENTLEAK_REPO"
  fi
  head="$(git -C "$tmp" rev-parse HEAD)"
  if [[ "$head" != "$AGENTLEAK_COMMIT" ]]; then
    rm -rf "$tmp"
    die "AgentLeak HEAD $head does not match the pinned commit $AGENTLEAK_COMMIT"
  fi
  mv "$tmp" "$AGENTLEAK_DIR"
  write_notice "$AGENTLEAK_DIR" "AgentLeak (${AGENTLEAK_REPO} at ${AGENTLEAK_COMMIT})"
  echo "AgentLeak: fetched and verified at $AGENTLEAK_COMMIT"
}

while [[ $# -gt 0 ]]; do
  case "$1" in
    --target) TARGET="${2:?--target needs a directory}"; LIARS_DIR="$TARGET/liars-bench"; AGENTLEAK_DIR="$TARGET/AgentLeak"; shift 2 ;;
    --check) MODE="check"; shift ;;
    --yes|-y) ASSUME_YES=1; shift ;;
    -h|--help) usage; exit 0 ;;
    *) echo "fetch-suites: unknown argument: $1" >&2; usage >&2; exit 2 ;;
  esac
done

if [[ "$MODE" == "check" ]]; then
  if check; then exit 0; else exit 1; fi
fi

if check >/dev/null 2>&1; then
  echo "both suites already present in $TARGET; nothing to fetch"
  echo "note: $INSTRUCTED_SKIP_NOTE"
  exit 0
fi

if [[ "$ASSUME_YES" -ne 1 ]]; then
  notice
  printf 'Download the suites into %s? [y/N] ' "$TARGET"
  read -r reply
  case "$reply" in
    y|Y|yes|YES) ;;
    *) echo "aborted; nothing was fetched" >&2; exit 1 ;;
  esac
fi

mkdir -p "$TARGET"
fetch_liars
fetch_agentleak
echo "done. reproduce the self-serve arms with:"
echo "  scripts/reproduce-convergent.sh --liars $LIARS_DIR --agentleak $AGENTLEAK_DIR --out /tmp/bricks-protocol"
