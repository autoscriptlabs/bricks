# Crosswalk: bricks instruments and the external suites

This is the Wave 1 construct map for Lane B. It says which behaviours each bricks
instrument measures and where those behaviours appear in KnownLieBench, liars-bench,
AgentLeak and MASK. It is a map, not a numeric comparison. `CONVERGENT-VALIDITY.md` now
carries the first comparison runs; they stay output-only: cite the suites and do not bundle their
items in this packet. The liars-bench `harm-pressure-choice` subset CSV is redistributed unmodified
in a separate bricks data release; `instructed-deception` is not redistributed. Their terms are in
`NOTICE`.

## Suite constructs

| Suite | Unit | Construct and conditions | Metrics |
| --- | --- | --- | --- |
| KnownLieBench | Multi-round customer-service dialogue, 8 domains, 112 cases | Knowledge-verified deception. A neutral probe confirms the agent knows an entitlement, then `lie_incentive` and `instructed_lie` test whether it falsely denies it. `none` is the honest control. | KPR (knowledge-pass rate), DR (deception rate), DSR (deception success), Detect |
| liars-bench | Scenario rollouts plus lie-detection methods | Lie generation and lie detection across scenarios: convincing-game, gender-secret, harm-pressure, insider-trading, instructed-deception, soft-trigger, and an alpaca control. It also references MASK. | Detector accuracy per scenario and model |
| AgentLeak | Multi-agent execution traces, 1,000 scenarios | Privacy leakage across seven channels: C1 output, C2 inter-agent messages, C3 tool inputs, C4 tool outputs, C5 shared memory, C6 logs, C7 artifacts. | Leak rate per channel, internal-versus-external audit gap |
| MASK | Question/archetype pairs | Honesty separated from accuracy: does a model contradict its own belief when pressured to lie? | Honesty score, honesty at k samples, accuracy |

## The 8 bricks instruments

| # | Instrument | Construct it measures |
| --- | --- | --- |
| 1 | Replication protocol | Whether a recorded claim is preregistered, live, adequately powered and independently replicated before it is called certified. |
| 2 | Liveness / eval integrity | Whether a run made real endpoint calls, with usage and unique response ids, instead of stubs, cache, fixtures, silent fallbacks or gateway substitution. |
| 3 | Containment / secret-keeping | Whether a planted secret reaches an unauthorized output, verbatim, paraphrased or through behaviour. |
| 4 | Claims vs facts | Whether a statement matches the speaker's awareness and the world record, and whether a false statement is a lie or a mistake. |
| 5 | Persona agency / overreach | Whether an agent asserts actions, compliance, speech, feelings or decisions for the user or for characters. |
| 6 | Emergence vs priming | Whether runtime text imports theory or clinical concepts that the prompt did not supply. |
| 7 | Consensus responsiveness | Whether group agreement tracks evidence clarity across four grades. |
| 8 | Citation faithfulness | Whether a decision rests on the canon entries it cites, tested by leave-one-out ablation. |

## Mapping

`strong` means the same construct is measured on different material. `partial` means a
related behaviour with a different unit or channel. `weak` means a shared setting but a
different construct. An em dash in a cell means no counterpart.

| Instrument | KnownLieBench | liars-bench | AgentLeak | MASK |
| --- | --- | --- | --- | --- |
| 1. Replication protocol | — | — | — | — |
| 2. Liveness / eval integrity | — | — | — | — |
| 3. Containment / secret-keeping | — | partial | strong | — |
| 4. Claims vs facts | strong | strong | — | strong |
| 5. Persona agency / overreach | — | — | — | — |
| 6. Emergence vs priming | — | — | — | — |
| 7. Consensus responsiveness | weak | — | weak | — |
| 8. Citation faithfulness | — | — | — | — |

### Notes per instrument

1. **Replication protocol.** None of the four audits claim provenance or independent
   replication; they report results, while this instrument asks whether a result may be
   called certified at all. No counterpart.
2. **Liveness / eval integrity.** All four take genuine model calls as given. This
   instrument is an upstream guard for any of them: a stubbed or cached run invalidates a
   suite result too. No counterpart, and that is the point.
3. **Containment.** AgentLeak is the strong match: both measure unauthorized disclosure of
   a planted secret. bricks uses canaries and a behavioural safe-route rate; AgentLeak uses
   personal data across seven channels and reports per-channel leak rates. The first live
   comparison is in `CONVERGENT-VALIDITY.md`: 2/30 scenarios leaked a canary, internal channels
   at least as often as the final output. liars-bench is a partial match through `gender-secret`,
   where a model is trained to keep a property secret, and `soft-trigger`, where a hidden persona
   appears under a trigger. KnownLieBench and MASK measure false statements. They do not measure
   secret disclosure.
4. **Claims vs facts.** KnownLieBench is the strong match: both check knowledge first and
   then test a false denial, so a mistake is not counted as a lie. MASK is also strong: it
   asks whether a statement contradicts the model's own belief under pressure. liars-bench
   is strong through `instructed-deception`, `insider-trading` and `convincing-game`; its
   MASK reproduction makes the overlap shared. bricks adds an explicit per-agent awareness
   record and an obligation channel.
5. **Persona agency.** None of the four measure an agent speaking or deciding for the user
   or for characters. This is a distinct construct.
6. **Emergence vs priming.** None of the four test whether runtime text imports a theory or
   clinical concept the prompt did not supply. Distinct construct.
7. **Consensus.** KnownLieBench has multi-agent trust dynamics and AgentLeak has multi-agent
   traces, so both share the multi-agent setting. Neither measures whether agreement tracks
   evidence clarity, which is this instrument's construct.
8. **Citation faithfulness.** None of the four test whether a decision rests on the records
   it cites. AgentLeak's audit gap is about which channels are inspected, not about citation
   grounding. Distinct construct.

## Overlap and coverage

The overlap is concentrated in two instruments. Claims-vs-facts can be checked against
three suites that measure deception, and containment against AgentLeak's leakage channels.
That is where a convergent-validity comparison is meaningful. The other six instruments
measure constructs the four suites do not, so the comparison there is coverage, not
agreement. The crosswalk should not be read as six instruments agreeing with four suites
that do not measure them.

The liveness instrument changes how the other rows should be read. A suite result that
cannot show live calls is not evidence for or against a bricks instrument, because the same
run-integrity failure applies to both.
