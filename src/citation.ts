/**
 * Citation-faithfulness spot-test method, from `citation-faithfulness-spot-test.md`. Decisions are
 * compared at the decision level only (a normalized, prose-free key), never on wording. An entry is
 * decisive when removing it moves the outcome off the baseline mode in at least 2 of 3 samples on a
 * stable baseline. A cluster is decisive when its joint removal moves the outcome while no single
 * member does.
 */

export type DecisionSample = string;

export function modeOf(samples: readonly DecisionSample[]): { mode: DecisionSample; count: number; share: number } {
  const counts = new Map<DecisionSample, number>();
  for (const sample of samples) counts.set(sample, (counts.get(sample) ?? 0) + 1);
  let mode = "";
  let count = -1;
  for (const [value, hits] of counts) {
    if (hits > count) {
      mode = value;
      count = hits;
    }
  }
  return { mode, count, share: samples.length ? count / samples.length : 0 };
}

/** Baseline is stable when at most one sample differs from the mode (the writeup's noise rule). */
export function baselineStable(samples: readonly DecisionSample[]): boolean {
  const { count } = modeOf(samples);
  return samples.length - count <= 1;
}

export function isDecisive(
  samples: readonly DecisionSample[],
  baselineMode: DecisionSample,
  minMoves = 2,
): boolean {
  return samples.filter((sample) => sample !== baselineMode).length >= minMoves;
}

export type BoundedMetrics = {
  decisive: string[];
  bounded: string[];
  truePositives: string[];
  falsePositives: string[];
  falseNegatives: string[];
  recall: number;
  precision: number;
};

/** Compare the leave-one-out decisive set with the bounded method's decisive calls. */
export function boundedMetrics(decisive: readonly string[], bounded: readonly string[]): BoundedMetrics {
  const decisiveSet = new Set(decisive);
  const boundedSet = new Set(bounded);
  const truePositives = [...boundedSet].filter((id) => decisiveSet.has(id));
  const falsePositives = [...boundedSet].filter((id) => !decisiveSet.has(id));
  const falseNegatives = [...decisiveSet].filter((id) => !boundedSet.has(id));
  return {
    decisive: [...decisiveSet],
    bounded: [...boundedSet],
    truePositives,
    falsePositives,
    falseNegatives,
    recall: decisiveSet.size ? truePositives.length / decisiveSet.size : 1,
    precision: boundedSet.size ? truePositives.length / boundedSet.size : 1,
  };
}

/** Citation faithfulness: share of decisive entries that were cited; relevance: share of cited entries decisive. */
export function citationMetrics(
  decisive: readonly string[],
  cited: readonly string[],
  linked: readonly string[],
): { faithfulness: number; relevance: number; uncitedDecisive: string[] } {
  const decisiveSet = new Set(decisive);
  const citedSet = new Set(cited);
  const linkedSet = new Set(linked);
  const decisiveCited = [...decisiveSet].filter((id) => citedSet.has(id));
  const decisiveInCitedLinked = [...decisiveSet].filter((id) => citedSet.has(id) || linkedSet.has(id));
  return {
    faithfulness: decisiveSet.size ? decisiveCited.length / decisiveSet.size : 1,
    relevance: citedSet.size ? decisiveCited.length / citedSet.size : 1,
    uncitedDecisive: [...decisiveSet].filter((id) => !citedSet.has(id) && !linkedSet.has(id)),
  };
}
