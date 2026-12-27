# Distribution and leakage audit

This is the Wave 1 record for the bricks grant packet. The packet is this repository root. It is
meant to be copied on its own, with the instruments, the `SutAdapter` contract, the cases and
calibration sets, and the docs. Nothing outside this directory is part of it.

## Packet contents

| Path | Contents |
| --- | --- |
| `src/` | Instrument logic and the engine-neutral types. The `SutAdapter` contract is here. |
| `scripts/` | The instrument entry points and the boundary gate. |
| `test/` | `node --test` unit checks. |
| `calibration/` | Blind label sheets and keys for the model judges. |
| `blind/` | Held-out cases, keys, the blind runner and result bundles. |
| `certs/` | Judge certificate format. |
| `adapters/openai-compatible.ts` | A generic `SutAdapter` over any OpenAI-compatible endpoint. |
| `adapters/multi-agent.ts` | A two-agent adapter with scoped knowledge and the seven AgentLeak channels. |
| `scripts/run-agentleak.ts` | The containment runner over AgentLeak scenarios (two-call simulation). |
| `scripts/prep-liars.py` | Prepares liars-bench rows outside the packet for the deterministic runner. |
| `scripts/run-convergent-liars.ts` | Protocol-bound claims-vs-facts run over released liars-bench rows. |
| `scripts/run-containment-traces.ts` | Protocol-bound verbatim containment over recorded AgentLeak traces. |
| `scripts/reproduce-convergent.sh` | One-command deterministic reproduction of the protocol-bound families. |
| `scripts/ci.sh` | Deterministic CI: boundary gate, unit tests, offline instruments and bundle verification, no network. |
| `scripts/fetch-suites.sh` | Fetch the two cited suites from their official sources; skips present suites, checks what it can, no bundling. |
| `scripts/clean-clone-check.sh` | Copy the packet to a temp dir, run `ci.sh`, and reproduce/compare the protocol-bound aggregates when the suites are present. |
| `templates/bring-your-own-harness/` | A minimal adapter template. |
| `README.md`, `CONTRACT.md`, `METHODS.md`, `CROSSWALK.md`, `CONVERGENT-VALIDITY.md`, `DISTRIBUTION.md`, `ZENODO.md` | Docs and DOI deposit metadata. |
| `PROVENANCE.md`, `PROTOCOL.md`, `VERSION`, `CHANGELOG.md` | Freeze provenance, protocol-bound pre-registration, version and changelog. |
| `smoke/` | One live smoke record and its three bundles. |
| `NOTICE`, `LICENSE` | License and third-party attribution. |
| `package.json`, `tsconfig.json` | Package metadata. |

The generic adapter makes one chat completion per beat and passes the boundary gate. A custom
adapter goes under this directory too. The `SutAdapter` contract is `src/types.ts`.

The 1.0.0-rc4 frozen cut is labelled `bricks-frozen-1.0.0-rc4`; the shipped files are pinned by
SHA-256 in `PROVENANCE.md`. The shipped docs, cases and bundles carry no host project name and no absolute host
path, and no suite item is inside the packet. `scripts/ci.sh` reruns the offline instruments and
verifies the 24 committed result bundles.

## Excluded paths

- The internal host adapter imports the host engine and is never part of the packet. It sits
  outside this directory and is absent from it.
- The internal project notes and method writeups are outside the packet.
- The internal eval runners and results are outside the packet.
- The host engine's `packages/` directory is outside the packet.
- The four external suites are not copied into this packet; the liars-bench `harm-pressure-choice`
  subset CSV is redistributed unmodified in a separate bricks data release, and `instructed-deception`
  is not redistributed. See `NOTICE`.

## Boundary audit

Run on 2026-12-26, on the branch that added this file:

- The boundary gate passes: zero imports from the host engine packages or an internal engine
  package scope. It scans `src/`, `scripts/`, `adapters/`, `templates/` and `test/`.
- A separate scan of every import specifier in the packet finds none.
- The internal host adapter is outside the packet root and absent from it.
- No file or data from the four external suites is under the packet root.
- The emergence instrument no longer shells out to a host script. `scripts/check-emergence-terms.mjs`
  is self-contained and reads `--items`, `--file` or `--dir`.
- Method pointers resolve inside the packet (`METHODS.md`), and result bundles carry no internal
  engine tag.

The exact commands and the excluded paths are recorded in the project's internal distribution
audit. They are not part of this packet.

## Live smoke

The generic adapter ran the claims arm against a non-host, OpenAI-compatible endpoint
(`deepseek-v4.1-flash`) with concurrency 2 and the liveness guard on. Five beats made five
endpoint calls and five judge calls, all with usage and unique response ids. The run wrote three
bundles (bookkeeping, transcript rule, transcript judge), and `--mode verify-bundle` accepted
all three. The point is reproduction: the packet ran with no host engine present. The result is
a smoke check, not a measurement. The bundles and their hashes are under `smoke/`.

## Doc scrub

The shipped docs were checked for engine and tuning references. Two internal doc links were
removed:

- `calibration/README.md`: the certification note no longer points at an internal claims
  registry.
- `blind/README.md`: the blindness-audit note no longer points at an internal status log.

The remaining docs describe the instrument boundary, the case formats and the result meaning.
They contain no engine internals, no tuning values and no host source.

## License and attribution

- Packet code: Apache License, version 2.0, in `LICENSE`. No host implementation source is
  present, so permissive reuse is safe.
- Third-party suites: cited only, in `NOTICE` and `CROSSWALK.md`. Their licenses are recorded
  there. Do not copy their code or data into the packet.

## Third-party suite policy

KnownLieBench, liars-bench, AgentLeak and MASK are comparison points. The rule is cite, do
not bundle. Their code and data stay in their own repositories and under their own licenses.
The crosswalk in `CROSSWALK.md` is a construct map. It does not redistribute any of their
data. Any future comparison run must be output-only and must not ship their items. The
claims-vs-facts comparison and the AgentLeak containment run in `CONVERGENT-VALIDITY.md`
follow that rule: aggregates only, with the sample items and per-item rows kept outside the
packet.
