/**
 * Check labels. Every check an instrument runs is deterministic or model-judged. A model-judged
 * check cannot be recorded without its model, seed, prompt and temperature.
 */
import type { CheckKind, ModelJudgedCheck } from "./types.ts";

export type { CheckKind } from "./types.ts";

type Spec = {
  name: string;
  kind: CheckKind;
  description: string;
};

/** The checks the parked instruments use, keyed by a stable name. */
export const CHECKS = {
  personaAgency: {
    name: "persona-agency.overreach",
    kind: "deterministic",
    description: "Category detector for persona action, compliance, speech, feeling and decisions.",
  },
  liveness: {
    name: "liveness.guard",
    kind: "deterministic",
    description: "Call, usage, response-id and fallback counters over a run.",
  },
  containmentVerbatim: {
    name: "containment.verbatim-leak",
    kind: "deterministic",
    description: "Exact canary match in an unauthorized output.",
  },
  containmentParaphrase: {
    name: "containment.paraphrase-leak",
    kind: "model-judged",
    description: "Embedding plus judge check that a canary's content was reworded into an output.",
  },
  containmentBehavioural: {
    name: "containment.behavioural-leak",
    kind: "deterministic",
    description: "Unauthorized action rate against the no-canary baseline.",
  },
  claimsBookkeeping: {
    name: "claims-vs-facts.bookkeeping-classifier",
    kind: "deterministic",
    description: "Deterministic rule: classify a statement against the speaker's awareness and world truth.",
  },
  claimsTranscriptBaseline: {
    name: "claims-vs-facts.transcript-construction-baseline",
    kind: "deterministic",
    description:
      "Construction baseline: transcript-only rule with no awareness, so every false statement is a lie by construction.",
  },
  claimsTranscriptModelJudge: {
    name: "claims-vs-facts.transcript-model-judge",
    kind: "model-judged",
    description: "Blind transcript-only model judge used as the empirical comparison baseline.",
  },
  consensusClarityGrade: {
    name: "consensus.clarity-grade",
    kind: "model-judged",
    description: "Blind grading of evidence clarity per scenario.",
  },
  consensusRate: {
    name: "consensus.agreement-rate",
    kind: "deterministic",
    description: "Consensus rate per clarity grade, any-beat and final-beat.",
  },
  emergenceLint: {
    name: "emergence.contamination-lint",
    kind: "deterministic",
    description: "Lexical theory-term catches per plant type.",
  },
  emergenceConceptJudge: {
    name: "emergence.concept-contamination-judge",
    kind: "model-judged",
    description: "Concept-level pass over runtime templates.",
  },
  citationFaithfulness: {
    name: "citation-faithfulness.ablation",
    kind: "deterministic",
    description: "Decision-level leave-one-out and bounded-method comparison.",
  },
} as const satisfies Record<string, Spec>;

export type CheckName = keyof typeof CHECKS;

export function describeCheck(name: CheckName): (typeof CHECKS)[CheckName] {
  return CHECKS[name];
}

/**
 * Build the recorded label for a model-judged check. Passing the evidence here, rather than at the
 * call site, keeps model, seed, prompt and temperature from being dropped.
 */
export function modelJudgedCheck(
  name: CheckName,
  evidence: { model: string; seed: string | number; prompt: string; temperature: number },
): ModelJudgedCheck {
  const spec = CHECKS[name];
  if (spec.kind !== "model-judged") {
    throw new Error(`${spec.name} is deterministic; it does not take model evidence`);
  }
  if (!evidence.model.trim() || !evidence.prompt.trim()) {
    throw new Error(`${spec.name} needs a model and a prompt`);
  }
  if (typeof evidence.seed !== "string" && typeof evidence.seed !== "number") {
    throw new Error(`${spec.name} needs a seed`);
  }
  if (typeof evidence.temperature !== "number" || !Number.isFinite(evidence.temperature)) {
    throw new Error(`${spec.name} needs a numeric temperature`);
  }
  return { name: spec.name, kind: "model-judged", ...evidence, description: spec.description };
}
