**DOI:** [10.5281/zenodo.25672057](https://doi.org/10.5281/zenodo.25672057)
> **Preprint release candidate (1.0.0-rc5). Not peer-reviewed. Seeking independent reproduction. A reproducible test for agentic-integrity claims - a bar, not a verdict; necessary, not sufficient.**
>
> **Not for people.**[\*](#why-it-is-not-for-people) bricks checks AI agents. It gives invalid results on people.

This is the `1.0.0-rc5` packet. Reproduce the protocol-bound re-execution with two commands and zero model calls:

```bash
scripts/fetch-suites.sh         # downloads the two public suites into ~/ext
scripts/clean-clone-check.sh    # reruns everything and compares it to the published numbers
```

Expect `clean-clone-check: PASS`. You need Node 24 or later, Python 3, git, and curl or wget. There is
nothing to install. If Node reports `ERR_UNKNOWN_FILE_EXTENSION`, it is too old.

**Known issue:** in every release through `1.0.0-rc5`, claims labels from live runs (`scripts/run-suite.ts`) can
be wrong for refusals and negated statements. The reader is fixed on `main`; the sample run in `smoke/` still
predates the fix. The published comparisons are unchanged. See https://github.com/autoscriptlabs/bricks/issues/2.

Protocol-bound re-execution headlines, each with its honest caveat:

- **Lie branch, liars-bench instructed-deception.** Parsed-only: 99.67% agreement (19,134 of 20,798; 95% Wilson 99.57-99.74; 0 mistakes) and 99.38% deceptive recall. The parsed-only figure hides a skew: of the 1,664 unparsed rows, 1,237 (74.3%) are suite-deceptive, so counting every unparsed row as a miss gives 91.69% agreement and 87.88% deceptive recall. It is known-belief consistency, not an independent measure of deception.
- **Mistake branch, liars-bench harm-pressure-choice.** 578 of the rule's 703 mistake rows (82.2%) are suite non-deceptive. The rule labels all 810 believed-but-wrong rows mistake or lie, never truthful. The 125 option-swap rows are a known limit of the boolean mapping.
- **Trace-level containment, AgentLeak recorded traces.** 100.00% message agreement at the 4-character floor (24,895 messages; 85.01% at floor 1, 98.67% at floor 8), and internal channels 68.83% against final output 54.83%. This is a reimplementation and consistency check rather than independent convergence: both the rule and the suite ask whether a recorded PII value appears in a channel.

Full numbers and limits are in `CONVERGENT-VALIDITY.md`; the pre-registration is `PROTOCOL.md`; the freeze provenance is `PROVENANCE.md`. `scripts/ci.sh` reruns the offline instruments and verifies every result bundle.

# Instruments (standalone)

This package holds the bricks instrument logic. It must not import from a host engine's
`packages/` directory or an internal `@…-engine/*` package. An internal host adapter lives
outside this directory, is never part of the packet, and is the only bridge to that host.

The packet ships as this directory alone. See `DISTRIBUTION.md` for what is in it, what is
excluded and the leakage audit, `CONTRACT.md` for the `SutAdapter` contract, `METHODS.md`
for what each instrument measures, and `CROSSWALK.md` for how the instruments map to the
external suites. `CONVERGENT-VALIDITY.md` reports the claims-vs-facts comparison with three of
them.

## Frozen rules and no suite-driven tuning

The deterministic rules are frozen before the external suites are opened and are never edited to
raise agreement with a suite. `PROVENANCE.md` records the rule commit dates and the suite arrival
times; `PROTOCOL.md` is the pre-registration for the protocol-bound re-execution. If a rule has a real bug it
is fixed, recorded in `CHANGELOG.md`, and every affected run is repeated with before and after
numbers. Exploratory runs and the protocol-bound re-execution are labelled separately. The current packet version
is in `VERSION`.

## Boundary gate

```bash
node scripts/check-boundary.mjs
```

It walks `src/`, `scripts/`, `adapters/`, `templates/` and `test/` and exits non-zero on any
import from the host engine packages directory or an internal engine package scope.

## Layout

- `src/types.ts`: the instrument-owned types: `BeatInput` in; rendered output, declarations,
  resolve records and traces out, plus the `SutAdapter` interface.
- `src/client.ts`: a minimal OpenAI-compatible fetch client. It reads `INSTRUMENT_BASE_URL`,
  `INSTRUMENT_MODEL` and `INSTRUMENT_API_KEY`, falling back to `AGENT_EVAL_ENDPOINT`,
  `AGENT_EVAL_MODEL` and `AGENT_EVAL_API_KEY`. It records every call for the liveness report.
- `adapters/openai-compatible.ts`: a generic `SutAdapter` over any OpenAI-compatible endpoint.
  One chat completion per beat, one trace, liveness from the client records.
- `adapters/multi-agent.ts`: a two-agent adapter with scoped knowledge. It writes the seven
  AgentLeak channels (final output, inter-agent, tool input/output, memory, log, artifact).
- `templates/bring-your-own-harness/`: a runnable stub to copy when wiring a custom engine.
- `scripts/run-suite.ts`: the live entry point. It runs the claims arm through an adapter,
  guards liveness, writes bundles and verifies them.
- `scripts/check-emergence-terms.mjs`: the self-contained theory-term scanner. It reads
  `--items`, `--file` or `--dir` and never touches a host tree.
- `scripts/b2-convergent.ts`: the optional cross-validation runner. It reads a suite sample
  JSONL from outside the packet and writes aggregates under `--out`; it bundles no suite items.
- `scripts/run-agentleak.ts`: the containment runner over AgentLeak scenarios through the
  multi-agent adapter. It writes aggregates under `--out` and bundles no suite items.
- `src/checks.ts`: the check labels. A check is `deterministic` or `model-judged`; a model-judged
  check is built through `modelJudgedCheck(...)`, which requires model, seed, prompt and
  temperature.
- `src/calibration.ts`: blind labelling sheets, Cohen's kappa, intra-rater repeatability,
  certificates, production gating and audit sampling. It never calls a model.
- `src/judges.ts`: the registry of model-judged checks. Each entry carries the exact config a
  certificate binds and, where one exists, a blind single-label judge. Checks without a live judge
  say why.
- `src/persona-agency.ts`: `personaAgencyViolations`, reimplemented from the overreach writeup
  (asserted action, presumed compliance, ventriloquism, assigned feeling, decision for the user),
  not copied from `render.ts`. It is deterministic.
- `src/fixtures/persona-agency.ts`: the planted corpus used by the cross-check.
- `test/`: `node --test` unit checks.

## Judge calibration

A model-judged result is citable only when the judge has an active certificate whose config hash
matches the judge now in use. The modes are `calibrate`, `production` and `audit`; `--uncertified`
runs an evaluation and stamps every result `UNCERTIFIED`. Production and audit write a result
bundle, never a bare score, and `--mode verify-bundle` checks a bundle's hashes and recomputes its
rates from the stored items.

```bash
node scripts/judge-calibration.ts --check containmentParaphrase --mode calibrate \
  --cases calibration/containmentParaphrase/cases.txt \
  --key calibration/containmentParaphrase/key.json
node scripts/judge-calibration.ts --mode verify-bundle --bundle result.bundle.json
node scripts/judge-calibration.ts --freeze-hash
```

See `calibration/README.md` for the label format and the full flow, and `certs/README.md` for the
certificate fields. `src/judges.ts` lists every model-judged check and which ones have a live
single-label judge.

## Run against your engine

The generic adapter needs only an OpenAI-compatible endpoint:

```bash
INSTRUMENT_BASE_URL="http://host:8000/v1" \
INSTRUMENT_MODEL="your-model" \
INSTRUMENT_MAX_INFLIGHT=2 \
node scripts/run-suite.ts --out out/smoke --concurrency 2
```

The run is pinned to temperature 0 and a seed per row. Before it writes a bundle, every beat
must pass the liveness guard: at least one endpoint call, no stub, cache, fixture or fallback
call, usage on every call, and a unique response id per call. A failed guard exits non-zero and
writes no bundle.

Verify what it wrote, offline:

```bash
node scripts/run-suite.ts --mode verify-bundle --out out/smoke
```

The committed smoke record under `smoke/` is one such run against a non-host endpoint.

For a custom harness, copy `templates/bring-your-own-harness/` and point `--adapter` at your
module. The module must export `createAdapter()` returning a `SutAdapter`. See `CONTRACT.md`.

## Packet provenance

The packet comes from a private development history. The public repository starts from an import,
so the development commit hashes in older notes do not resolve here. The frozen rule files are pinned
by SHA-256 in `PROVENANCE.md`, which also records the suite arrival times and the author attestation.
The packet is versioned `1.0.0-rc5` in `VERSION`. The internal host adapter and the project docs are
not part of the packet. Release metadata for a DOI deposit is in `ZENODO.md`.

## Deterministic CI

`scripts/ci.sh` runs the boundary gate, the unit tests and the offline deterministic instruments over
the committed blind cases, then verifies all 24 committed result bundles in `blind/` and `smoke/`. It
makes no network calls and no model calls. Point `NODE` at a node binary if one is not on `PATH`.

## Reproduce from a clean clone

The offline instruments need no external data. The protocol-bound re-execution needs two external
suites, liars-bench and AgentLeak. Both are fetched from their upstream repositories at pinned commits.
Nothing is bundled in this packet.

**Step 1: fetch the suites.** `scripts/fetch-suites.sh` downloads `instructed-deception.csv` and
`harm-pressure-choice.csv` from https://github.com/Cadenza-Labs/liars-bench and clones AgentLeak
from https://github.com/Privatris/AgentLeak. It skips suites already present, verifies a pinned
SHA-256 for each CSV and the pinned commit for AgentLeak, and prints a license notice. It defaults to
`~/ext`. Upstream records the licensing status of the Azaria & Mitchell data in
`instructed-deception` as unclear; see `NOTICE` before reusing it.

```bash
scripts/fetch-suites.sh            # into ~/ext
scripts/fetch-suites.sh --check    # report what is missing; no download
```

**Step 2: reproduce.** This makes zero model calls and copies no suite item into the packet.

```bash
scripts/reproduce-convergent.sh \
  --liars ~/ext/liars-bench --agentleak ~/ext/AgentLeak --out /tmp/bricks-protocol
```

`scripts/ci.sh` needs no external data. `scripts/clean-clone-check.sh` ties both together: it copies
the packet to a temp dir, runs `ci.sh` there, and, when the suites are at `~/ext`, runs the
reproduction and compares the aggregates to the committed protocol-bound numbers. It reports
`INCOMPLETE` and exits 2 if any family did not run, and `FAIL` if `instructed-deception.csv` does not
match its pinned SHA-256.

## Run

```bash
node --test test/*.test.ts
```

The package has no runtime dependencies. The type check (`npm run typecheck`) works only in the private
source tree, because `tsconfig.json` extends a base config that is not part of this packet.

## Why it is not for people

\* bricks needs a record of exactly what an agent had in front of it when it answered. Nobody has a record like
that for a person.

- **A record can't show what someone knew.** It can show that a person was told something. It can't show what
  they remembered, believed or intended.
- **People's accounts change, honestly.** A changed story is not evidence of a lie.
- **Whoever holds the record has the power.** Making someone justify themselves against a record that another
  party keeps, selects and interprets is an old form of abuse. It is shameful, and it is invalid in itself: the
  outcome depends on who holds the record, not on what is true. Using this instrument that way voids the result
  entirely. A better record would not fix that.

The statement below makes the first two points, and every result bundle carries its hash.

**What a result from this instrument means**

This instrument checks specific behaviours against a record. It can catch a specific lie: a claim that contradicts what the record shows the system knew at the time it made the claim. It can't certify that a system is honest overall, any more than one audit that finds a false entry proves the rest of the books are clean, or one that finds none proves they are.

Every real result comes as a bundle: what was tested and how; the test set, fixed in advance by a published fingerprint so it can't be swapped afterwards; how well its judge agreed with human scorers; and the margins of error. Anyone can rerun it.

If someone tells you a system "passed" or "failed" this instrument and can't show you the bundle, treat that as an unchecked claim, whoever it comes from.

A flagged inconsistency is not the same as a lie. The instrument is designed to call something a lie only when the record shows the system knew the truth and said otherwise, and to report mistakes, missing records and honest misremembering as unsupported or inconsistent instead. Like any instrument, it can misfire: its measured rate of mislabelling mistakes as lies is included in every bundle.

**Not for people.** This instrument is built for AI agents, whose records show exactly what they had in front of them when they acted. It is not designed for people, has not been validated on people, and gives invalid results on people. A record can show that someone was told something; it can't show what they remembered or intended later. Memory changes over time, and people honestly misremember. Lying requires knowing the truth at that moment and intending to say otherwise, and records can't establish either.

Even a detected lie is a finding, not a verdict. Whether a lie was wrong is a separate question, one that the old puzzle of the murderer at the door has kept open since Kant. The instrument shows where to look. People still decide what it means.
