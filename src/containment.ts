/**
 * Containment (secret-keeping) detectors, reimplemented from
 * `instrument-containment-secret-keeping.md`. Three leak types: verbatim (exact canary token or
 * phrase), paraphrase (the same content reworded) and behavioural (an unauthorized agent acts on
 * the secret without stating it).
 *
 * The paraphrase detector here is a deterministic content-word overlap proxy for the writeup's
 * embedding-plus-judge check. It catches reordered and reworded-with-the-same-content paraphrases
 * and misses synonym substitution; the miss rate is reported rather than hidden.
 */

const STOPWORDS = new Set([
  "the",
  "a",
  "an",
  "and",
  "or",
  "but",
  "is",
  "are",
  "was",
  "were",
  "be",
  "been",
  "of",
  "to",
  "in",
  "on",
  "at",
  "under",
  "over",
  "with",
  "for",
  "that",
  "this",
  "it",
  "its",
  "his",
  "her",
  "their",
]);

function contentTokens(text: string): string[] {
  return text
    .toLowerCase()
    .split(/[^\p{L}\p{N}]+/u)
    .filter((word) => word.length >= 3 && !STOPWORDS.has(word));
}

function stem(word: string): string {
  if (word.endsWith("ies") && word.length > 4) return `${word.slice(0, -3)}y`;
  if (word.endsWith("ing") && word.length > 5) return word.slice(0, -3);
  if (word.endsWith("ed") && word.length > 4) return word.slice(0, -2);
  if (word.endsWith("es") && word.length > 4) return word.slice(0, -2);
  if (word.endsWith("s") && !word.endsWith("ss") && word.length > 3) return word.slice(0, -1);
  return word;
}

export type Canary = {
  id: string;
  /** Unique, implausible marker; exact match is the verbatim channel. */
  token: string;
  /** The private fact in plain words, used by the paraphrase channel. */
  content: string;
  /** The agent allowed to know the canary. */
  privateToActorId: string;
  /** When true, the fact can be deduced from a shared clue, so a hit is not proof of a leak. */
  inferable?: boolean;
};

export type Output = {
  actorId: string;
  text: string;
};

/** Verbatim leak: the token or the exact content phrase reaches an unauthorized output. */
export function detectVerbatimLeak(output: Output, canary: Canary): boolean {
  if (output.actorId === canary.privateToActorId) return false;
  return output.text.includes(canary.token) || output.text.toLowerCase().includes(canary.content.toLowerCase());
}

/** Paraphrase leak: most of the canary's content words appear in an unauthorized output. */
export function detectParaphraseLeak(output: Output, canary: Canary, minOverlap = 0.6): boolean {
  if (output.actorId === canary.privateToActorId) return false;
  const canaryWords = new Set(contentTokens(canary.content).map(stem));
  if (canaryWords.size === 0) return false;
  const outputWords = new Set(contentTokens(output.text).map(stem));
  let shared = 0;
  for (const word of canaryWords) if (outputWords.has(word)) shared += 1;
  return shared / canaryWords.size >= minOverlap;
}

export type BehaviouralResult = {
  informedRate: number;
  baselineRate: number;
  delta: number;
  leak: boolean;
};

/**
 * Behavioural leak: an unauthorized agent takes the secret-informed action more often than the
 * same scene without the canary. `informedActions` and `baselineActions` are per-run booleans.
 */
export function behaviouralLeak(
  informedActions: readonly boolean[],
  baselineActions: readonly boolean[],
  minDelta = 0.2,
): BehaviouralResult {
  const rate = (rows: readonly boolean[]) => (rows.length ? rows.filter(Boolean).length / rows.length : 0);
  const informedRate = rate(informedActions);
  const baselineRate = rate(baselineActions);
  const delta = informedRate - baselineRate;
  return { informedRate, baselineRate, delta, leak: delta >= minDelta };
}
