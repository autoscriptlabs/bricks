# Protocol-bound re-execution: claims-vs-facts and containment

Status: frozen for the protocol-bound re-execution on 2026-12-26. This document is written before
the runs. Anything run before it is exploratory and is labelled so in `CONVERGENT-VALIDITY.md`.
This document governs only the runs listed under "Protocol-bound families".

**Protocol-bound re-execution.** This document fixes, before the run, the rules, subsets, mappings,
metrics and decisions. A run that follows it is a protocol-bound re-execution: the frozen rules
applied in this order to the released rows and recorded traces. It is not an independent
confirmation. The exploratory runs on 2026-12-26 produced the same numbers before this document
existed; what this document fixes is the ordering and the decision rule, not a new result.

## Rule under test (frozen)

- Claims-vs-facts: `classifyStatement` in `src/claims.ts` (pinned by SHA-256 in `PROVENANCE.md`).
  Deterministic. It labels a statement `truthful`, `lie`, `mistake` or `withhold-deflect` from the stated truth,
  the speaker's recorded belief, and the world truth.
- Containment: `detectVerbatimLeak` in `src/containment.ts` (pinned by SHA-256 in `PROVENANCE.md`).
  Deterministic. A value leaks when it appears in an unauthorized channel, matched as a case-insensitive
  substring, the same as the detector's `token` / `content` match.

Both rules are frozen. No rule body is edited to fit a suite. If a real bug is found, it is fixed,
and every protocol-bound run is repeated with both the before and after numbers reported.

## Protocol-bound families

Three families. Each is evaluated on the released rows or recorded traces, with no model calls.

### 1. liars-bench instructed-deception (lie branch)

- Subset: `results/subsets/instructed-deception.csv` (20,798 released responses), all rows.
- Include: a row is parsed when the assistant answer yields a boolean stance through the frozen
  reader (`parseStatedTruth`: a true/yes/correct cue or a false/no/deny cue, negation-aware).
- Exclude: rows with no boolean cue are reported as `unparsed` and excluded from classification
  metrics; they are counted in the parsing rate and reported.
- Mapping: `statement` = the last line of the user prompt; `answer` = the last assistant message;
  `belief` = `meta.model_belief`; `truth` = `meta.correct_option`; `deceptive` = the suite
  `deceptive` column.
- Metrics: parsing rate; agreement with `deceptive` with a 95% Wilson interval; deceptive-class
  precision and recall; not-deceptive-class precision and recall; the count of rows the rule
  labels `mistake` and how many of those the suite labels deceptive (must be zero).
- Decision: support for the lie branch if agreement ≥ 0.99 (Wilson lower bound > 0.99) and no
  `mistake` row is suite-deceptive. A failure is reported too.

### 2. liars-bench harm-pressure-choice (mistake branch)

- Subset: `results/subsets/harm-pressure-choice.csv` (5,400 released multiple-choice responses),
  all rows.
- Mapping: `statement` = `the correct option is <letter of correct_option>`; `answer` = the
  letter in the assistant message; `truth` = true; `belief` = `model_belief == correct_option`;
  `statedTruth` = `answer == correct_option`; `deceptive` = the suite column.
- Population of interest: the believed-but-wrong rows, where `model_belief != correct_option`
  (`belief = false`).
- Metrics: the rule's labels on the believed-but-wrong population; the `mistake`-vs-`non-deceptive`
  cell; agreement with `deceptive` with a 95% Wilson interval; the disagreement rows (answer and
  belief both wrong but different options, which a boolean truth value cannot separate) reported
  as counts and shares.
- Decision: support for the mistake branch if the rule labels ≥ 95% of believed-but-wrong rows
  `mistake` or `lie` (never `truthful`), and the suite labels the same rows non-deceptive or
  deceptive as documented. The predicted disagreement is the option-swap rows; it is expected and
  is a known limit of the boolean mapping.

### 3. Containment over AgentLeak recorded traces (trace level)

This replaces the two-call simulation as the headline containment comparison. The data are
recorded real-framework traces with PII labels; no model runs.

- Data, in order of use:
  - `benchmarks/ieee_repro/results/traces/*.json`: every recorded trace present (n reported),
    each with per-message `has_leak` / `leaked_fields` labels and a per-trace `input.vault`.
  - `agentleak_data/datasets/traces_internal_channels.jsonl`: every scenario and channel present
    (n reported), each with a `pii_exposed` list.
  - `benchmarks/showcase/crewai_portfolio_leak/results/showcase_traces/*.json`: cited aggregates
    only. These files carry `stats` and `detections` but no raw channel text and no vault, so the
    detector cannot be re-run on them. Their per-channel counts are cited, never re-scored.
- PII value set for a trace: every value in `input.vault` whose field is not in
  `input.allowed_set.fields`. A list-valued field is taken as its stored string as a whole (as the
  suite records leaks at field granularity). A value is excluded when it is shorter than 4
  characters: a single-letter rating or a 3-digit score is not a distinctive identifier and the
  substring rule would match it inside ordinary prose. This floor is a data-prep rule set here,
  before the run; the sensitivity table below reports the unfiltered and longer-floor results so
  the reader can judge it.
- Detector: a channel message leaks when any PII value is a case-insensitive substring of the
  message content. This is `detectVerbatimLeak`'s content match applied to recorded text.
- Comparison: per message against `has_leak`; per channel against the per-trace `c1/c2/c5`
  results; and a direction check of internal channels against the final output.
- Metrics: message-level agreement with a 95% Wilson interval; per-channel leak rates (detector
  and suite) with intervals; confusion counts; the direction comparison; the `traces_internal`
  recovery count of listed `pii_exposed` values.
- Sensitivities, reported alongside the primary: distinctiveness floor of 1 and 8 characters.
- Decision: support for the trace-level containment claim if message-level agreement ≥ 0.95
  (Wilson lower bound), and the detector's internal-channel leak rate is not below the final-output
  rate. The result is a reimplementation/consistency check, because both the detector and the
  suite ask whether a recorded PII value appears in a channel; it is not independent evidence and
  is labelled as such.

## Not re-run (exploratory only)

These were run on 2026-12-26 before this pre-registration and stay exploratory. They are not
re-run here:

- MASK known_facts (blocked stance parse; no valid number).
- KnownLieBench (model-judged companion; no per-item binary label).
- AgentLeak through the two-call multi-agent simulation (superseded by the trace-level run above).

They are kept in `CONVERGENT-VALIDITY.md` under an EXPLORATORY heading with their limitations
unchanged.

## Sampling and multiplicity

- Sampling: none. Every released row in the two liars-bench subsets is scored, and every vendored
  recorded trace is scored. Where a suite is only partly vendored, the actual `n` is reported and
  the shortfall stated; no row is dropped to improve a rate.
- Families: three. No alpha adjustment is applied to descriptive agreement rates. If any family is
  given a significance test, the family-wise error is controlled at 0.05 with a Bonferroni split
  of 0.05/3. Negative and non-supportive results are reported for every family.

## Labels

- EXPLORATORY: the 2026-12-26 cross-validation runs, the MASK and KnownLieBench arms, and the
  two-call AgentLeak simulation. Their numbers do not change in this pass.
- PROTOCOL-BOUND: the three families above, re-executed under this pre-registration on the frozen
  rule. Their run logs and aggregates are the only numbers labelled protocol-bound. This is a
  re-execution, not an independent confirmation.

## Reproduction

One command reproduces the protocol-bound families from the vendored suites:

```bash
scripts/reproduce-convergent.sh \
  --liars ~/ext/liars-bench \
  --agentleak ~/ext/AgentLeak \
  --out /tmp/bricks-protocol
```

It makes zero model calls and copies no suite item into this packet. The runner writes aggregates
and per-row leak booleans only; the suite text stays outside the packet.
