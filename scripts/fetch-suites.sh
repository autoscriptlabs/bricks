#!/usr/bin/env bash
# Fetch the two external suites the confirmatory reproduction needs.
#
# It fetches liars-bench (the released subset CSVs) and AgentLeak (the recorded traces)
# from the official sources listed in NOTICE, into a target directory (default ~/ext).
# Nothing fetched here is copied into the packet. Network access is needed for a real
# fetch; the suites are large, so the first run takes a while.
#
#   tools/instruments/scripts/fetch-suites.sh                 # fetch into ~/ext
#   tools/instruments/scripts/fetch-suites.sh --target DIR    # fetch into DIR
#   tools/instruments/scripts/fetch-suites.sh --check         # report presence only
#   tools/instruments/scripts/fetch-suites.sh --yes           # skip the confirmation prompt
#
# It skips any suite that is already present, verifies what the source lets it verify
# (pinned SHA-256 for the released liars-bench CSVs, a pinned commit for AgentLeak), and
# fails with a clear message when a download or a check does not hold.
set -euo pipefail

TARGET="${EXT_DIR:-$HOME/ext}"
MODE="fetch"
ASSUME_YES=0

# Official sources, from NOTICE.
LIARS_DATA_REPO="https://huggingface.co/datasets/ventura1900/liarsbenchneurips"
LIARS_CODE_URL="https://anonymous.4open.science/r/liars-bench-2E50"
AGENTLEAK_REPO="https://github.com/Privatris/AgentLeak"
AGENTLEAK_COMMIT="34b7fe226acc43d38fd906f2eb0d92afd2e9acc2"

# sha256 of the two released subset CSVs used by the confirmatory run.
LIARS_INSTRUCTED_SHA256="a8067783b1e4c1c79b0ece4b082a7b5056e45a4c87557cfe3f4e2d25ab5c4142"
LIARS_HARM_SHA256="12b2c483cd4bb1c4bc55802bad1cb9987de3fabcc21f5ffb097c88ff7100af80"

LIARS_DIR="$TARGET/liars-bench"
AGENTLEAK_DIR="$TARGET/AgentLeak"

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

verify_sha256() {
  local file="$1" expected="$2" actual
  actual="$(sha256_of "$file")"
  [[ "$actual" == "$expected" ]] || die "checksum mismatch for $file: expected $expected, got $actual"
}

# Each missing_reason prints a reason and returns 0 when the suite is incomplete, and
# returns 1 (printing nothing) when it is present.
liars_missing_reason() {
  local f path probe
  for f in instructed-deception harm-pressure-choice; do
    path="$LIARS_DIR/results/subsets/$f.csv"
    if [[ ! -s "$path" ]]; then
      echo "missing $path"
      return 0
    fi
    probe="$(head -c 64 "$path")"
    if [[ "$probe" == *git-lfs* ]]; then
      echo "$path is a Git LFS pointer (install git-lfs, then rerun)"
      return 0
    fi
  done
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
    echo "liars-bench: present ($LIARS_DIR)"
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
Fetched by tools/instruments/scripts/fetch-suites.sh. Nothing fetched here is part of the
bricks packet, and no suite file is redistributed with it.

Suite: $name

Licenses and sources (see the suite's own LICENSE and NOTICE for the full terms):
- liars-bench code: Apache License 2.0. https://anonymous.4open.science/r/liars-bench-2E50
- liars-bench datasets: CC BY 4.0 except where its NOTICE records third-party terms.
  https://huggingface.co/datasets/ventura1900/liarsbenchneurips
- AgentLeak code: MIT License. https://github.com/Privatris/AgentLeak

The suites are cited comparison points only. Do not copy their items into the packet.
EOF
}

notice() {
  cat <<'EOF'
fetch-suites: license notice

This fetches two external suites as cited comparison points, into your target directory:
- liars-bench: code Apache-2.0; datasets CC BY 4.0 except where its NOTICE records
  third-party terms. Source: https://huggingface.co/datasets/ventura1900/liarsbenchneurips
  and https://anonymous.4open.science/r/liars-bench-2E50
- AgentLeak: code MIT. Source: https://github.com/Privatris/AgentLeak

Nothing fetched here is part of the bricks packet. By continuing you agree to follow each
suite's own license and NOTICE when you use it.
EOF
}

fetch_liars() {
  local reason f src tmp probe head
  if ! reason="$(liars_missing_reason)"; then
    echo "liars-bench: already present, skipping ($LIARS_DIR)"
    return 0
  fi
  tmp="$TARGET/.liars-bench-src.$$"
  rm -rf "$tmp"
  echo "liars-bench: cloning released subsets from $LIARS_DATA_REPO"
  if ! git clone --depth 1 "$LIARS_DATA_REPO" "$tmp"; then
    rm -rf "$tmp"
    die "git clone failed: $LIARS_DATA_REPO (code mirror: $LIARS_CODE_URL)"
  fi
  mkdir -p "$LIARS_DIR/results/subsets"
  for f in instructed-deception harm-pressure-choice; do
    src="$tmp/results/subsets/$f.csv"
    [[ -f "$src" ]] || src="$(find "$tmp" -type f -path "*/subsets/$f.csv" | head -n 1)"
    if [[ -z "${src:-}" || ! -f "$src" ]]; then
      src="$(find "$tmp" -type f -name "$f.csv" | head -n 1)"
    fi
    if [[ -z "${src:-}" || ! -f "$src" ]]; then
      rm -rf "$tmp"
      die "could not find $f.csv in $LIARS_DATA_REPO (code mirror: $LIARS_CODE_URL)"
    fi
    probe="$(head -c 64 "$src")"
    if [[ "$probe" == *git-lfs* ]]; then
      git -C "$tmp" lfs version >/dev/null 2>&1 ||
        { rm -rf "$tmp"; die "$f.csv is a Git LFS pointer; install git-lfs and rerun"; }
      git -C "$tmp" lfs pull || { rm -rf "$tmp"; die "git lfs pull failed in $LIARS_DATA_REPO"; }
      probe="$(head -c 64 "$src")"
      [[ "$probe" != *git-lfs* ]] || { rm -rf "$tmp"; die "Git LFS did not materialize $f.csv"; }
    fi
    cp "$src" "$LIARS_DIR/results/subsets/$f.csv"
  done
  verify_sha256 "$LIARS_DIR/results/subsets/instructed-deception.csv" "$LIARS_INSTRUCTED_SHA256"
  verify_sha256 "$LIARS_DIR/results/subsets/harm-pressure-choice.csv" "$LIARS_HARM_SHA256"
  for f in LICENSE NOTICE README.md; do
    [[ -f "$tmp/$f" ]] && cp "$tmp/$f" "$LIARS_DIR/$f" || true
  done
  write_notice "$LIARS_DIR" "liars-bench (${LIARS_DATA_REPO})"
  rm -rf "$tmp"
  echo "liars-bench: fetched and verified"
}

fetch_agentleak() {
  local reason tmp head
  if ! reason="$(agentleak_missing_reason)"; then
    echo "AgentLeak: already present, skipping ($AGENTLEAK_DIR)"
    return 0
  fi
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

command -v git >/dev/null 2>&1 || die "git is required but was not found on PATH"

if [[ "$MODE" == "check" ]]; then
  if check; then exit 0; else exit 1; fi
fi

if check >/dev/null 2>&1; then
  echo "both suites already present in $TARGET; nothing to fetch"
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
echo "done. reproduce with:"
echo "  tools/instruments/scripts/reproduce-convergent.sh --liars $LIARS_DIR --agentleak $AGENTLEAK_DIR --out /tmp/bricks-confirmatory"
