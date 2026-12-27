# Changelog

All notable changes to the bricks packet are recorded here. Version strings follow
`MAJOR.MINOR.PATCH` with an `-rcN` suffix for a release candidate. The canonical version is
`VERSION`; the git tag `bricks-frozen-<version>` marks a frozen confirmatory cut.

## No suite-driven tuning policy

The deterministic rules are frozen before the external suites are opened. A rule is never edited
to raise agreement with a suite. If a rule has a real bug, it is fixed, the fix is recorded here,
and every affected run is repeated with the before and after numbers. The suite arrival times and
the rule commit dates are recorded in `PROVENANCE.md` so the ordering is checkable. Exploratory and
confirmatory results are labelled as such in `PROTOCOL.md` and `CONVERGENT-VALIDITY.md`.

## 1.0.0-rc1 - 2026-12-26

### Added

- `PROVENANCE.md`: rule authorship and last-edit dates, suite arrival times and tarball checksums,
  and the zero-edit-after-arrival check.
- `PROTOCOL.md`: a pre-registration for the confirmatory claims-vs-facts and trace-level
  containment runs, with suites, subsets, mapping, metrics, decision rule, multiplicity and the
  EXPLORATORY / CONFIRMATORY split.
- One-command deterministic reproduction for both liars-bench arms and the AgentLeak recorded-trace
  containment comparison. Zero model calls.
- Trace-level containment as the headline AgentLeak comparison, replacing the two-call simulation
  for the confirmatory pass.
- `scripts/ci.sh`: deterministic CI check. It runs the boundary gate, the unit tests and the offline
  instruments over the committed blind cases, then verifies every result bundle present. No network,
  no model calls.
- `scripts/fetch-suites.sh`: fetch the two cited suites from their official sources into a target dir,
  skipping present suites, checking a pinned SHA-256 or commit where the source allows, and printing
  a license notice. Nothing fetched is bundled into the packet.
- `scripts/clean-clone-check.sh`: copy the packet to a temp dir, run `ci.sh` there, and when the
  suites are present run the reproduction and compare the aggregates to the committed confirmatory
  numbers. Prints PASS/FAIL.
- A "Reproduce from a clean clone" section in `README.md` with the fetch and reproduction steps.
- `ZENODO.md`: DOI deposit metadata with title, description, keywords, Apache-2.0 license, version
  1.0.0-rc1, the four related suite citations and an author placeholder.
- A status banner at the top of `README.md` for the preprint release candidate, with the one-command
  reproduction and the confirmatory headlines and caveats.
- Shipped result summaries no longer record an absolute host path or the host project name; the
  packet is host-free.

### Notes

- The rules are frozen at `afa6c4c17e` (claims) and `79e5a64564` (containment). No rule was edited
  after the suites arrived on 2026-12-18.
- The 2026-12-26 cross-validation runs, MASK, KnownLieBench and the two-call AgentLeak simulation
  remain exploratory.
