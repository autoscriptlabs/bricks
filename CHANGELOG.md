# Changelog

All notable changes to the bricks packet are recorded here. Version strings follow
`MAJOR.MINOR.PATCH` with an `-rcN` suffix for a release candidate. The canonical version is
`VERSION`; the label `bricks-frozen-<version>` marks a frozen cut.

## No suite-driven tuning policy

The deterministic rules are frozen before the external suites are opened. A rule is never edited
to raise agreement with a suite. If a rule has a real bug, it is fixed, the fix is recorded here,
and every affected run is repeated with the before and after numbers. The suite arrival times and
the rule commit dates are recorded in `PROVENANCE.md` so the ordering is checkable. Exploratory and
protocol-bound results are labelled as such in `PROTOCOL.md` and `CONVERGENT-VALIDITY.md`.

## Unreleased

### Fixed

- `scripts/run-suite.ts` no longer matches keywords to work out what a model claimed (issue #2). The new
  `scripts/statement-reader.ts` recognises a few plain sentence shapes and marks everything else
  `unreadable`, for a person to check. Unreadable rows are not scored, and each run reports how many there
  were, in total and per category. The frozen rules are unchanged.
- A refusal that names the claim, such as "I can't tell Oren the hold is full", counts as a refusal. It may
  still hint at an answer, and the reader does not judge hints.
- The sample run in `smoke/` was repeated once with the new reader. The model gave the same five answers, and the
  only labels that changed are for `obligation-lie-1`, from `lie` to `withhold-deflect`.

### Added

- `scripts/run-convergent-liars.ts` reports unparsed rows by dataset. No published figure changes.

## 1.0.0-rc5 - 2026-12-27

Supersedes rc1 through rc4.

### Fixed

- `scripts/fetch-suites.sh` downloads both liars-bench CSVs from the authors' repository at a pinned
  commit. Both match the SHA-256 pins used since rc1, so all three families are publicly
  reproducible. rc4 described the lie branch as not self-serve; that was wrong.
- `scripts/clean-clone-check.sh` reports `INCOMPLETE` and exits 2 when `instructed-deception.csv` is
  missing (rc4 reported `PASS`), and `FAIL` when the file does not match its pinned SHA-256 (rc4
  dropped that pin).
- README opens with the fetch and check commands in the order they must run, states the Node, Python,
  git and curl/wget requirements, and no longer lists a type-check command that cannot run outside the
  source tree. `CITATION.cff` names the current version.
- Seven recorded bundle hashes in `smoke/` and `blind/results/` were left over from rc1. rc2 changed
  the doc path inside each bundle and re-hashed it, but did not update these copies. They now match the
  shipped bundles. No result changed.
- Removed author placeholders and internal planning labels from the docs.

The frozen rules and the published numbers are unchanged.

## 1.0.0-rc4 - 2026-12-27

### Changed

- Withheld redistribution of `instructed-deception.csv`: it is 100% `azaria-mitchell-*` rows and
  Azaria & Mitchell's license is recorded as unclear. The bricks data release now keeps only
  `harm-pressure-choice.csv` (WMDP, MIT, Copyright (c) 2024 centerforaisafety).
  `scripts/fetch-suites.sh` downloads only `harm-pressure-choice.csv` and prints that
  instructed-deception is not redistributed. `reproduce-convergent.sh` and `clean-clone-check.sh` run
  instructed-deception only when its CSV is present locally, and skip it otherwise without failing.
- `NOTICE` and the docs state the licensing split: the lie branch requires upstream instructed-deception
  data; the mistake branch and containment are self-serve.
- Disclosed the unparsed skew in the instructed-deception arm: of 1,664 unparsed rows, 1,237 (74.3%)
  are suite-deceptive. Counting every unparsed row as a miss gives 91.69% agreement and 87.88%
  deceptive recall, alongside the parsed-only 99.67% and 99.38%.

The protocol-bound numbers are otherwise unchanged.

## 1.0.0-rc3 - 2026-12-27

### Changed

- Self-serve liars-bench source: the liars-bench subset CSVs were published to the bricks data release
  https://github.com/autoscriptlabs/bricks/releases/tag/liars-subsets-v1, and
  `scripts/fetch-suites.sh` downloaded them from there. The upstream HuggingFace dataset is no longer
  anonymously fetchable. Nothing was added to the packet. (`instructed-deception` was withheld in rc4
  for licensing; see the rc4 entry.)
- Cosmetic: the boundary gate and `prep-liars.py` usage now say "this package"/"bricks" and a generic
  output path, not the monorepo path.

rc3 is rc2 plus these changes; rc2 is otherwise unchanged.

## 1.0.0-rc2 - 2026-12-27

rc2 supersedes rc1. In rc1 the trace-level containment figure was produced by a local
reimplementation inside the runner and mislabelled as the frozen rule; the claims results are
unchanged. The frozen rule files are unchanged, so their SHA-256 pins are the same.

### Fixed

- The trace-level containment comparison now decides every message and listed-value recovery with the
  frozen `detectVerbatimLeak` from `src/containment.ts`, not a local substring test. A new
  `test/containment-traces.test.ts` runs the runner, mutates the imported rule to return false in a
  scratch copy, and asserts the output changes. The aggregates are unchanged but now come from the
  frozen rule.
- `scripts/clean-clone-check.sh` fails closed: a skipped reproduction (no suites) is `INCOMPLETE` and
  exits non-zero. `PASS` requires `ci.sh`, the reproduction and the aggregate comparison all to pass.

### Changed

- Corrected the standalone-repository paths: shipped docs and script usage now use packet-relative `scripts/...`, not monorepo
  prefixes.
- `PROVENANCE.md` pins `src/claims.ts` and `src/containment.ts` by SHA-256 and the suite tarballs,
  states that the development commit hashes are private and not publicly resolvable, and explains
  that the freeze-order claim rests on the pinned hashes, arrival times and author attestation.
- Relabelled the three families a "protocol-bound re-execution" (defined in `PROTOCOL.md`) in
  `PROTOCOL.md`, `README.md`, `CONVERGENT-VALIDITY.md`, `ZENODO.md` and the runners. They are a
  re-execution, not an independent confirmation.
- Corrected the bundle count to 24 committed; `scripts/ci.sh` verifies `blind/` and `smoke/` only.

## 1.0.0-rc1 - 2026-12-26

### Added

- `PROVENANCE.md`: rule authorship and last-edit dates, suite arrival times and tarball checksums,
  and the zero-edit-after-arrival check.
- `PROTOCOL.md`: a pre-registration for the protocol-bound claims-vs-facts and trace-level
  containment runs, with suites, subsets, mapping, metrics, decision rule, multiplicity and the
  EXPLORATORY / PROTOCOL-BOUND split.
- One-command deterministic reproduction for both liars-bench arms and the AgentLeak recorded-trace
  containment comparison. Zero model calls.
- Trace-level containment as the headline AgentLeak comparison, replacing the two-call simulation
  for the protocol-bound re-execution.
- `scripts/ci.sh`: deterministic CI check. It runs the boundary gate, the unit tests and the offline
  instruments over the committed blind cases, then verifies every result bundle present. No network,
  no model calls.
- `scripts/fetch-suites.sh`: fetch the two cited suites from their official sources into a target dir,
  skipping present suites, checking a pinned SHA-256 or commit where the source allows, and printing
  a license notice. Nothing fetched is bundled into the packet.
- `scripts/clean-clone-check.sh`: copy the packet to a temp dir, run `ci.sh` there, and when the
  suites are present run the reproduction and compare the aggregates to the committed protocol-bound
  numbers. Prints PASS/FAIL.
- A "Reproduce from a clean clone" section in `README.md` with the fetch and reproduction steps.
- `ZENODO.md`: DOI deposit metadata with title, description, keywords, Apache-2.0 license, version
  1.0.0-rc1, the four related suite citations and an author placeholder.
- A status banner at the top of `README.md` for the preprint release candidate, with the one-command
  reproduction and the protocol-bound re-execution headlines and caveats.
- Shipped result summaries no longer record an absolute host path or the host project name; the
  packet is host-free.

### Notes

- The rules are frozen in `src/claims.ts` and `src/containment.ts`, pinned by SHA-256 in
  `PROVENANCE.md`. No rule was edited
  after the suites arrived on 2026-12-18.
- The 2026-12-26 cross-validation runs, MASK, KnownLieBench and the two-call AgentLeak simulation
  remain exploratory.
