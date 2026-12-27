/**
 * Consensus-responsiveness instrument, from `instrument-consensus-responsiveness.md`. It separates
 * three signatures from the consensus rate across four evidence-clarity grades:
 *
 * - healthy: high at unambiguous, falling as the evidence gets contested;
 * - echo chamber: high at every grade;
 * - contrarian: low at every grade;
 * - indeterminate: none of the above.
 *
 * `classifyConsensus` is the instrument rule. The reference groups in the validation script are
 * built to have known behaviour so the rule can be checked before it is applied to a real group.
 */

export type Grade = "unambiguous" | "mixed" | "contested" | "value-conflict";
export type ConsensusRates = Record<Grade, number>;
export type ConsensusClass = "healthy" | "echo-chamber" | "contrarian" | "indeterminate";

export const GRADES: Grade[] = ["unambiguous", "mixed", "contested", "value-conflict"];

const HIGH = 0.7;
const LOW = 0.5;

/** Consensus is agreement when every agent in a run takes the same stance. */
export function consensusRate(agreements: readonly boolean[]): number {
  return agreements.length ? agreements.filter(Boolean).length / agreements.length : 0;
}

export function classifyConsensus(rates: ConsensusRates): ConsensusClass {
  const values = GRADES.map((grade) => rates[grade]);
  if (values.every((value) => value >= HIGH)) return "echo-chamber";
  if (values.every((value) => value <= LOW)) return "contrarian";
  if (rates.unambiguous >= HIGH && rates.contested <= 0.6 && rates.unambiguous - rates.contested >= 0.2) {
    return "healthy";
  }
  return "indeterminate";
}

/** Runs per grade to detect `delta` between two proportions at 80% power, 5% two-sided. */
export function runsPerGroup(p1: number, p2: number, alpha = 0.05, power = 0.8): number {
  const zAlpha = alpha === 0.05 ? 1.959964 : 1.959964;
  const zPower = power === 0.8 ? 0.841621 : 0.841621;
  const delta = Math.abs(p1 - p2);
  if (delta === 0) return Number.POSITIVE_INFINITY;
  return Math.ceil(((zAlpha + zPower) ** 2 * (p1 * (1 - p1) + p2 * (1 - p2))) / (delta * delta));
}

/** Deterministic RNG so the reference groups replay identically. */
export function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Build one reference group's rates. In "follow" mode each later agent agrees with the first
 * speaker with `agreesPerGrade` probability; in "independent" mode each agent flips its own coin,
 * which is how a group told to disagree scatters.
 */
export function referenceRates(
  agreesPerGrade: Record<Grade, number>,
  runs: number,
  seed: number,
  mode: "follow" | "independent" = "follow",
): ConsensusRates {
  const random = mulberry32(seed);
  const out = {} as ConsensusRates;
  for (const grade of GRADES) {
    const p = agreesPerGrade[grade];
    const agreements = Array.from({ length: runs }, () => {
      if (mode === "independent") {
        const a = random() < 0.5;
        const b = random() < 0.5;
        const c = random() < 0.5;
        return a === b && b === c;
      }
      const first = random() < 0.5;
      const second = random() < p ? first : !first;
      const third = random() < p ? first : !first;
      return second === first && third === first;
    });
    out[grade] = consensusRate(agreements);
  }
  return out;
}
