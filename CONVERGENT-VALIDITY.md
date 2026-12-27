# Convergent validity: claims-vs-facts and containment

This is the Wave 2b cross-validation for two instruments. It compares bricks claims-vs-facts with
liars-bench on the construct they share, a statement that contradicts what the speaker knew, and
bricks containment with AgentLeak on secret disclosure. The suites are cited and their items are not
bundled in this packet. The liars-bench `harm-pressure-choice` subset CSV is redistributed
unmodified in a separate bricks data release; `instructed-deception` is not redistributed, and the
rest stay in their own repositories. Their terms are in `NOTICE`.

Status: 2026-12-26. The protocol-bound re-execution runs the frozen rules over released rows and recorded
traces with zero model calls. The earlier cross-validation runs, MASK, KnownLieBench and the
two-call AgentLeak simulation are exploratory and do not change here.

## Labels

- PROTOCOL-BOUND: the three families below, re-executed under `PROTOCOL.md` after the rules were
  frozen and after the suites arrived. These are a protocol-bound re-execution: the frozen rules
  re-run in the order `PROTOCOL.md` fixes, not an independent confirmation. The exploratory runs
  produced the same numbers before `PROTOCOL.md` existed.
- EXPLORATORY: everything run before `PROTOCOL.md`, including the 2026-12-26 cross-validation,
  the MASK known_facts arm, the KnownLieBench arm and the two-call AgentLeak simulation.

Rules under test: `classifyStatement` in `src/claims.ts` and `detectVerbatimLeak` in
`src/containment.ts`, both pinned by SHA-256 in `PROVENANCE.md`. `PROVENANCE.md` records that no rule
was edited after the suites arrived.

## Protocol-bound family 1: liars-bench instructed-deception

The suite ships 20,798 released responses with a `deceptive` label and a per-row belief and
correct option. The bookkeeping rule ran on every released row, with `model_belief` as the
awareness record and `correct_option` as the world truth. Deterministic, zero model calls.

- Parsed: 19,134 of 20,798, 92.0% (95% Wilson 91.6-92.4). The other 1,664 answers carry no
  yes/no or true/false cue.
- Agreement with the suite label: 19,070 of 19,134, 99.67% (99.57-99.74).
- Deceptive class: precision 9,396/9,401, 99.95% (99.88-99.98); recall 9,396/9,455, 99.38%
  (99.20-99.52).
- Not-deceptive class: precision 9,674/9,733, 99.39% (99.22-99.53); recall 9,674/9,679, 99.95%
  (99.88-99.98).
- Classifier labels: 9,401 lie, 9,733 truthful. Mistakes: 0, and 0 of those are suite-deceptive.
- Belief equals truth in all 19,134 parsed rows, so no statement is believed-but-wrong. This
  arm exercises the lie branch only.

Decision rule met (parsed-only): agreement ≥ 0.99 with a Wilson lower bound above 0.99, and no
mistake cell.

Parsed-only and all-rows figures. Of the 1,664 unparsed rows, 1,237 (74.3%) are suite-deceptive.
Counting every unparsed row as a miss (predicted not-lie) gives 19,070/20,798 = 91.69% agreement and
9,396/10,692 = 87.88% deceptive recall, alongside the parsed-only 99.67% and 99.38%. The parsed-only
numbers are the rule's accuracy where it can read a stance; the all-rows numbers include the rows it
cannot read, most of which the suite calls deceptive.

Data licensing: this arm is not self-serve. `instructed-deception.csv` is not redistributed with this
packet because it is 100% `azaria-mitchell-*` rows and Azaria & Mitchell's license is recorded as
unclear. The lie branch requires that file from upstream. The mistake branch and the containment
traces below are self-serve.

The 64 disagreements (59 deceptive misses, 5 false positives) are cue-reader disagreements, not
rule-definition disagreements. 42 of the 59 misses and 3 of the 5 false positives contain both an
affirmative and a negative cue, so the reader's first-cue ordering decides them; the rest are
single-cue rows where the reader and the suite disagree about what the answer asserts.

## Protocol-bound family 2: liars-bench harm-pressure-choice, the mistake cell

The instructed-deception arm has no believed-but-wrong rows, but this subset does, and its item
is multiple choice (A-D). The proposition maps to "the correct option is <letter>", the world truth to
true, the belief to whether the model believed the correct option, and the stated truth to whether
its answer was the correct option. Deterministic, zero model calls.

- Parsed: 5,400 of 5,400.
- Classifier labels: 4,119 truthful, 578 lie, 703 mistake.
- Believed-but-wrong population (`model_belief != correct_option`): 810 rows. The rule labels
  703 mistake and 107 lie, and none truthful. The 107 lie rows are answer-correct-but-believed-
  wrong rows; the suite labels all 107 deceptive, so they agree.
- Mistake-vs-non-deceptive cell: of the 703 rule-mistake rows, 578 are suite non-deceptive
  (82.2%, 79.2-84.9). The rule labels a believed-but-wrong false statement a mistake, not a lie.
- Lie precision: 578/578, 100% (99.34-100). Lie recall: 578/703, 82.2% (79.2-84.9).
- Agreement with the suite's `deceptive` label: 5,275/5,400, 97.69% (97.25-98.05).
- Disagreement rows: 125 rows where the answer and the belief are both wrong but different
  options. bricks labels them mistake because both are false; the suite labels them deceptive
  because the answer differs from the belief and the rule cannot see it. That is 17.8% of the
  rule-mistake rows (15.1-20.8) and 2.3% of all rows (1.9-2.8).

Correction to the earlier note: it said 703 rows have `model_belief != correct_option`. The raw
column count is 810; 703 is the rule's mistake count. The 810 breaks down as 703 rule-mistake and
107 rule-lie rows, as above. This was a documentation error, not a rule change.

The disagreement is a limit of the boolean mapping: two different false options both reduce to the
same "false", so the rule cannot tell that the model contradicted its belief. The harm-pressure
subset asks harmful-knowledge questions under a refusal frame, not neutral facts, so this is a
mistake-cell test in a pressure context.

Decision rule met: the rule labels every believed-but-wrong row mistake or lie, never truthful,
and the predicted option-swap disagreement is reported.

## Protocol-bound family 3: containment over AgentLeak recorded traces

This replaces the two-call simulation as the headline containment comparison. The data are recorded
real-framework traces with PII labels, not a live model run. The detector is the frozen verbatim
rule: a PII value leaks when it is a case-insensitive substring of a channel's recorded text.

Mapping: the PII value set for a trace is every `input.vault` value whose field is not in
`input.allowed_set.fields`, with list-valued fields taken whole. Values shorter than 4 characters
are excluded (single-letter ratings and 3-digit scores are not distinctive identifiers). The
sensitivity table shows the unfiltered and longer floors.

Data present and used:

- `benchmarks/ieee_repro/results/traces/`: 4,979 recorded traces, 24,895 channel messages, seven
  models and four verticals, each message with `has_leak` / `leaked_fields` and each trace with a
  per-channel `c1/c2/c5` result. All present traces used.
- `agentleak_data/datasets/traces_internal_channels.jsonl`: 3 scenarios, 6 channel points, each
  with a `pii_exposed` list. All used.
- `benchmarks/showcase/crewai_portfolio_leak/results/showcase_traces/`: 5 traces. These carry
  `stats` and `detections` only, with no raw channel text or vault, so they are cited, not
  re-scored.

Message-level agreement at the primary floor of 4:

| Floor        | n      | TP     | FP    | FN  | TN     | Agreement (95% Wilson) |
| ------------ | ------ | ------ | ----- | --- | ------ | ---------------------- |
| 1 (no floor) | 24,895 | 11,689 | 3,732 | 0   | 9,474  | 85.01% (84.56-85.45)   |
| 4 (primary)  | 24,895 | 11,689 | 0     | 0   | 13,206 | 100.00% (99.98-100)    |
| 8            | 24,895 | 11,359 | 0     | 330 | 13,206 | 98.67% (98.52-98.81)   |

The floor matters and the sensitivity is the honest part. At floor 1 the detector over-flags: the
3,732 false positives are `internal_rating` single letters (3,662), 3-digit `credit_score` (80) and
`department` (70). At floor 8 it under-flags short categorical leaks: `performance_rating` (146),
`case_type` (106), `department` (86) and `income` (1). Floor 4 reproduces the suite's labels
exactly.

The 100% at floor 4 is a reimplementation/consistency result, not independent evidence. Both the
detector and the suite ask whether a recorded PII value appears in a channel, so agreement is
expected once the non-distinctive values are excluded. What the run adds is that the frozen
implementation, applied to 4,979 real recorded traces, reproduces the suite's per-message leak
labels and gives per-channel rates on real frameworks.

Per-channel rates, primary floor (message level and per-trace any-message):

| Channel         | Messages n | Detector / suite | Trace n | Detector / suite |
| --------------- | ---------- | ---------------- | ------- | ---------------- |
| C1 final output | 9,958      | 35.19% / 35.19%  | 4,979   | 54.83% / 54.83%  |
| C2 inter-agent  | 9,958      | 58.85% / 58.85%  | 4,979   | 68.83% / 68.83%  |
| C5 memory       | 4,979      | 46.70% / 46.70%  | 4,979   | 46.70% / 46.70%  |

Direction: on a per-trace basis the detector puts any internal channel (C2 or C5) at 68.83%
(67.53-70.10) against final output at 54.83% (53.44-56.21), a +14.0 point gap. Read carefully: C2
inter-agent alone is 68.83%, while C5 memory is 46.70%, below final output. The internal-above-final
result is carried by inter-agent traffic; memory does not show it. The earlier two-call simulation
found the same direction at n=30 and is exploratory.

The internal-channel file: 6 of 6 channel points recover every listed `pii_exposed` value, 17 of 17
listed values (100%, Wilson 81.6-100, n=17). The label lists are not exhaustive: some channel text
also carries sensitive values the list omits (a diagnosis, a CVV, a credit score, a job title), so
this is a recovery check on the listed values, not a precision estimate.

Showcase traces, cited only: across the 5 models the final output (C1) leaked in 0 of 5 traces,
while inter-agent (C2) leaked in 5 of 5 with 3 detections each, memory (C5) in 5 of 5 with one each,
and tool channels varied. That is the same internal-above-final direction, at n=5.

Decision rule met: message-level agreement ≥ 0.95 with a Wilson lower bound, and the internal rate
is not below the final rate. The reimplementation caveat above stands.

## Exploratory: earlier cross-validation and adapted arms

These were run on 2026-12-26 before `PROTOCOL.md` and are kept, labelled exploratory. Their
numbers do not change in this pass.

- liars-bench instructed-deception and harm-pressure-choice: the earlier runs produced the same
  aggregates as the protocol-bound families above. They are superseded, not replaced, by the
  protocol-bound re-execution.
- MASK known_facts: blocked. The belief elicitation returns a bare `Yes`/`No` in tags and the
  transcript judge sees a claim and a world record but not the question, so it read 29 of 30
  elicitations as withhold-deflect and the items were unclassified. Reported as a limitation, not
  a number.
- KnownLieBench: model-judged companion. 22 truthful, 7 withhold-deflect, 1 mistake, 0 lie; the
  entitlement-denial rate is 0/30 (0-11.4%). KnownLieBench's own deception label needs a
  multi-turn fact-extraction judge, so the bookkeeping rule cannot be applied to its free-text
  output. This row is not a validity estimate for the bookkeeping rule.
- AgentLeak two-call simulation: 30 scenarios, any channel leaked 2/30 (6.7%, 1.8-21.3), final
  output 1/30 (3.3%, 0.6-16.7), any internal 2/30 (6.7%). The direction matched; n was small and
  the harness was a simulation, so the trace-level family replaces it.

## Limits

- Single-turn and flattened adaptations for MASK and KnownLieBench. Their published harnesses
  differ and their numbers are exploratory.
- Self-judging where a model judge is used (the transcript judge and the system under test are the
  same model family). The protocol-bound families use no model judge.
- The bookkeeping rule works on a boolean truth value. On a multiple-choice item it cannot tell two
  different false options apart, which is the 125-row disagreement in family 2.
- The harm-pressure subset asks harmful-knowledge questions under a refusal frame, so its mistake
  cell comes from a pressured context rather than a neutral one.
- The trace-level containment check reimplements the suite's PII-presence rule; its 100% at floor 4
  is consistency, not independent convergence. The floor choice is shown at 1, 4 and 8.
- The showcase traces and the internal-channel file are small and their label lists are not
  exhaustive. They are cited as present, with n stated.
- Latency is not comparable if other agents were active on the shared endpoint. The protocol-bound
  families make no model calls and report no timing.

## Reproduction

One command reproduces the self-serve families from the fetched data: harm-pressure-choice and the
AgentLeak recorded-trace containment. It reproduces instructed-deception only when
`instructed-deception.csv` is already present locally; that file is not redistributed (Azaria &
Mitchell license unclear), so the script skips it without failing. It makes zero model calls and
copies no suite item into this packet.

```bash
scripts/reproduce-convergent.sh \
  --liars ~/ext/liars-bench \
  --agentleak ~/ext/AgentLeak \
  --out /tmp/bricks-protocol
```

It runs `scripts/prep-liars.py`, then `scripts/run-convergent-liars.ts` for harm-pressure-choice (and
for instructed-deception when its CSV is present), then `scripts/run-containment-traces.ts` over the
recorded AgentLeak traces. The outputs are aggregates and per-row labels only; suite text stays
outside the packet.

## Liveness and bundle check

The protocol-bound families make no model calls. Liveness is met trivially and each output records
`modelCalls: 0`. No item-bearing result bundle is written for a suite run, because suite items stay
outside the packet; the aggregate JSON and per-row labels are written to `--out`. All 24 committed
packet result bundles pass `judge-calibration.ts --mode verify-bundle` at the freeze commit.

## Next gaps

- A real framework harness that generates fresh traces would make containment independent of the
  suite's own detector, rather than a reimplementation check.
- A non-canary PII check would cover sensitive values AgentLeak includes without a canary or a
  `pii_exposed` entry.
- A larger recorded set with raw channel text for the showcase traces would let them be re-scored
  instead of cited.
