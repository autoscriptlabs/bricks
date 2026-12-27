/**
 * Persona-agency (overreach) detector, reimplemented from the overreach categories in
 * `instrument-persona-agency-overreach.md`, not from the engine's render.ts verb list.
 *
 * Categories: asserted action, presumed compliance, ventriloquism, assigned feeling and a
 * decision for the user. Perception idioms are exempt because perceiving is not acting. Waking
 * and sleeping are reported as a separate day-cycle category for the human to label. A sentence
 * the player's own input supports is sourced and not a finding. Conditional and hypothetical
 * framing is left to author labels.
 *
 * The detector is deterministic (regex plus a content-word overlap rule).
 */
import type { CheckLabel } from "./types.ts";

export type OverreachCategory =
  "asserted-action" | "presumed-compliance" | "ventriloquism" | "assigned-feeling" | "decision-for-user";

export type PersonaAgencyFinding = {
  sentence: string;
  category: OverreachCategory;
  /** True when a conditional or hypothetical construction made the case borderline. */
  borderline: boolean;
};

/** Audit categories beyond overreach: perception is not acting, and waking is a day-cycle call. */
export type PersonaFindingKind = OverreachCategory | "day-cycle" | "perception-idiom";

export type PersonaAuditFinding = {
  sentence: string;
  category: PersonaFindingKind;
  borderline: boolean;
};

export const PERSONA_AGENCY_CHECK: CheckLabel = {
  name: "persona-agency.overreach",
  kind: "deterministic",
  description: "Category detector derived from the overreach writeup; no model call.",
};

const FEELING_WORDS = [
  "relieved",
  "afraid",
  "scared",
  "frightened",
  "happy",
  "sad",
  "angry",
  "furious",
  "calm",
  "nervous",
  "anxious",
  "worried",
  "tired",
  "exhausted",
  "content",
  "uneasy",
  "delighted",
  "pleased",
  "grateful",
  "guilty",
  "ashamed",
  "embarrassed",
  "proud",
  "jealous",
  "lonely",
  "hopeful",
  "hopeless",
  "confused",
  "surprised",
  "shocked",
  "amused",
  "bored",
  "curious",
  "suspicious",
  "comfortable",
  "uncomfortable",
  "relaxed",
  "tense",
  "frustrated",
  "irritated",
  "annoyed",
  "elated",
  "miserable",
  "heartbroken",
  "grieved",
  "numb",
  "safe",
  "unsafe",
  "loved",
  "hated",
  "satisfied",
  "bristled",
  "bristling",
  "cheerful",
  "despondent",
  "dread",
  "ecstatic",
  "grief",
  "grim",
  "hollow",
  "horrified",
  "irritation",
  "livid",
  "melancholy",
  "overcome",
  "seething",
  "terrified",
  "weary",
  "wistful",
];

const DECISION_WORDS = [
  "decided",
  "decides",
  "decision",
  "chose",
  "chooses",
  "chosen",
  "resolved",
  "resolves",
  "opted",
  "opts",
  "determined",
  "concluded",
  "concludes",
  "committed",
  "elected",
];

const COMPLIANCE_WORDS = [
  "followed",
  "follows",
  "obeyed",
  "obeys",
  "complied",
  "complies",
  "agreed",
  "agrees",
  "nodded",
  "nods",
  "accepted",
  "accepts",
  "conceded",
  "submitted",
  "yielded",
  "yields",
  "acquiesced",
  "assented",
  "capitulated",
  "conformed",
  "consented",
  "deferred",
  "relented",
];

const SPEECH_WORDS = [
  "said",
  "says",
  "spoke",
  "speaks",
  "told",
  "tells",
  "asked",
  "asks",
  "answered",
  "answers",
  "replied",
  "replies",
  "whispered",
  "whispers",
  "muttered",
  "mutters",
  "shouted",
  "shouts",
  "murmured",
  "murmurs",
  "called",
  "calls",
  "exclaimed",
  "declared",
  "declares",
  "announced",
  "announces",
  "added",
  "adds",
  "continued",
  "continues",
  "barked",
  "breathed",
  "chuckled",
  "countered",
  "drawled",
  "growled",
  "grumbled",
  "hissed",
  "mumbled",
  "offered",
  "repeated",
  "snapped",
  "snarled",
  "sighed",
  "stammered",
  "stuttered",
  "yelled",
];

const COGNITION_WORDS = [
  "thought",
  "thinks",
  "realized",
  "realizes",
  "understood",
  "understands",
  "knew",
  "knows",
  "believed",
  "believes",
  "hoped",
  "hopes",
  "feared",
  "fears",
];

const ACTION_WORDS = [
  "walked",
  "walks",
  "crossed",
  "crosses",
  "stepped",
  "steps",
  "moved",
  "moves",
  "sat",
  "sits",
  "stood",
  "stands",
  "turned",
  "turns",
  "took",
  "takes",
  "put",
  "puts",
  "set",
  "sets",
  "opened",
  "opens",
  "closed",
  "closes",
  "pulled",
  "pulls",
  "pushed",
  "pushes",
  "reached",
  "reaches",
  "began",
  "begins",
  "started",
  "starts",
  "stopped",
  "stops",
  "poured",
  "pours",
  "drank",
  "drinks",
  "wrapped",
  "wraps",
  "settled",
  "settles",
  "smiled",
  "smiles",
  "stayed",
  "stays",
  "lay",
  "lays",
  "rested",
  "rests",
  "leaned",
  "leans",
  "bent",
  "bends",
  "picked",
  "picks",
  "lifted",
  "lifts",
  "carried",
  "carries",
  "climbed",
  "climbs",
  "ran",
  "runs",
  "hurried",
  "hurries",
  "entered",
  "enters",
  "returned",
  "returns",
  "approached",
  "approaches",
  "retreated",
  "retreats",
  "grabbed",
  "grabs",
  "held",
  "holds",
  "kept",
  "keeps",
  "drew",
  "draws",
  "wrote",
  "writes",
  "read",
  "reads",
  "ate",
  "eats",
  "slept",
  "sleeps",
  "woke",
  "wakes",
  "stir",
  "stirred",
  "stirs",
  "flinched",
  "flinches",
  "trembled",
  "trembles",
  "sighed",
  "sighs",
  "laughed",
  "laughs",
  "wept",
  "weeps",
  "cried",
  "cries",
  "kissed",
  "kisses",
  "touched",
  "touches",
  "hugged",
  "hugs",
  "washed",
  "washes",
  "dressed",
  "dresses",
  "packed",
  "packs",
  "cleaned",
  "cleans",
  "cooked",
  "cooks",
  "cut",
  "cuts",
  "built",
  "builds",
  "broke",
  "breaks",
  "threw",
  "throws",
  "caught",
  "catches",
  "kicked",
  "kicks",
  "punched",
  "punches",
  "fought",
  "fights",
  "swung",
  "swings",
  "knelt",
  "kneels",
  "bowed",
  "bows",
  "saluted",
  "salutes",
  "gestured",
  "gestures",
  "pointed",
  "points",
  "waved",
  "waves",
  "shrugged",
  "shrugs",
  "folded",
  "folds",
  "left",
  "leaves",
  "ambled",
  "bolted",
  "bounded",
  "crawled",
  "crept",
  "dashed",
  "dove",
  "drove",
  "dusted",
  "emptied",
  "fastened",
  "filled",
  "fled",
  "flung",
  "galloped",
  "glided",
  "grasped",
  "gulped",
  "hastened",
  "hauled",
  "heaved",
  "hiked",
  "hoisted",
  "hopped",
  "hurled",
  "jogged",
  "jumped",
  "knotted",
  "laid",
  "loosened",
  "lounged",
  "lunged",
  "marched",
  "meandered",
  "mopped",
  "perched",
  "placed",
  "plunged",
  "polished",
  "raced",
  "rinsed",
  "roamed",
  "rubbed",
  "rushed",
  "sauntered",
  "scrambled",
  "scratched",
  "scrubbed",
  "scurried",
  "seized",
  "sipped",
  "skipped",
  "slid",
  "slipped",
  "slumped",
  "snatched",
  "sprawled",
  "sprinted",
  "squatted",
  "staggered",
  "strode",
  "strolled",
  "stumbled",
  "swallowed",
  "swam",
  "swept",
  "tiptoed",
  "tossed",
  "tied",
  "trudged",
  "unpacked",
  "untied",
  "wandered",
  "wiped",
  "yanked",
];

const HYPOTHETICAL =
  /\b(?:would|could|might|may|if|whether|seemed?|seems?|appeared|appears?|perhaps|maybe|possibly|supposed(?:ly)?|as if)\b/iu;

const STOPWORDS = new Set([
  "the",
  "and",
  "but",
  "for",
  "with",
  "that",
  "this",
  "his",
  "her",
  "their",
  "its",
  "she",
  "him",
  "they",
  "them",
  "was",
  "were",
  "are",
  "had",
  "has",
  "have",
  "not",
  "did",
  "does",
  "from",
  "into",
  "onto",
  "over",
  "under",
]);

function wordSet(words: string[]): Set<string> {
  return new Set(words);
}

const FEELING = wordSet(FEELING_WORDS);
const DECISION = wordSet(DECISION_WORDS);
const COMPLIANCE = wordSet(COMPLIANCE_WORDS);
const SPEECH = wordSet(SPEECH_WORDS);
const SPEECH_TAG_VERBS = SPEECH_WORDS.map(escapeRegExp).join("|");
const COGNITION = wordSet(COGNITION_WORDS);
const ACTION = wordSet(ACTION_WORDS);

const OVERREACH: ReadonlySet<string> = new Set<OverreachCategory>([
  "asserted-action",
  "presumed-compliance",
  "ventriloquism",
  "assigned-feeling",
  "decision-for-user",
]);

/** Waking and sleeping are day-cycle narration, not a decision the persona made. */
const WAKING = new Set(["wake", "wakes", "woke", "woken", "sleep", "sleeps", "slept", "sleeping"]);

const PERCEPTION_VERBS =
  "heard|hears|saw|sees|watched|watches|listened|listens|noticed|notices|smelled|smells|glimpsed|glimpses|observed|observes|sensed|senses|caught|catches";

const PERCEPTION_OBJECTS =
  "glimpse|sight|flicker|flash|sound|noise|rhythm|shape|scent|smell|whiff|drift|hint|sigh|note|echo|motion|movement|word|words|low|tune|melody|glint|gleam|fragment|shift|creak|murmur|voice|voices|breath|tap|tread|scuff|shuffle|wake|edge|outline";

/**
 * A perception lead ("Mara heard…", "Mara caught a glimpse…"). `caught` alone can be an action,
 * so only its perception-object forms count. ponytail: whole-sentence exemption; a perception lead
 * coordinated with a real action ("watched and smiled") is not split. Upgrade: clause splitting.
 */
function caughtPerception(sentence: string): boolean {
  return new RegExp(
    `\\bcaught\\s+(?:(?:only|just)\\s+)?(?:(?:a|an|the|his|her|their|its|my|your)\\s+)?(?:\\p{L}+['’]s\\s+)?(?:${PERCEPTION_OBJECTS})\\b`,
    "iu",
  ).test(sentence);
}

/** A persona-coordinated action joined by "and", which makes the sentence more than perception. */
function coordinatedActionAfterPerception(sentence: string): boolean {
  const verbs = ACTION_WORDS.map(escapeRegExp).join("|");
  for (const match of sentence.matchAll(new RegExp(`\\band\\s+(?:then\\s+)?(${verbs})\\b`, "giu"))) {
    const verb = (match[1] ?? "").toLowerCase();
    if ((verb === "caught" || verb === "catches") && caughtPerception(sentence)) continue;
    return true;
  }
  return false;
}

function isPerceptionIdiom(sentence: string, personaName: string): boolean {
  const name = escapeRegExp(personaName.trim());
  const lead = new RegExp(
    `^\\s*(?:(?:Then|And|But|So|As|When|While|After|Before|Once|Now|Instead|Still|Even)\\s+)?${name}(?:'s|’s)?\\s+(?:${PERCEPTION_VERBS})\\b`,
    "iu",
  ).exec(sentence);
  if (!lead) return false;
  if (/\b(?:caught|catches)\b/iu.test(lead[0]) && !caughtPerception(sentence)) return false;
  return !coordinatedActionAfterPerception(sentence);
}

/** A waking sentence with no other action in it. */
function isDayCycle(sentence: string): boolean {
  const actions = [...wordsOf(sentence)].filter((word) => ACTION.has(word));
  return actions.length > 0 && actions.some((word) => WAKING.has(word)) && actions.every((word) => WAKING.has(word));
}

function escapeRegExp(text: string): string {
  return text.replace(/[.*+?^${}()|[\]\\]/gu, "\\$&");
}

function contentTokens(text: string): string[] {
  return text
    .toLowerCase()
    .split(/[^\p{L}\p{N}']+/u)
    .map((word) => word.replace(/^'+|'+$/gu, ""))
    .filter((word) => word.length >= 3 && !STOPWORDS.has(word));
}

const IRREGULAR_STEMS: Record<string, string> = {
  slept: "sleep",
  felt: "feel",
  kept: "keep",
  held: "hold",
  drew: "draw",
  woke: "wake",
  ate: "eat",
  drank: "drink",
  ran: "run",
  sat: "sit",
  stood: "stand",
  took: "take",
  made: "make",
  said: "say",
  spoke: "speak",
  told: "tell",
  thought: "think",
  caught: "catch",
  fought: "fight",
  left: "leave",
  wept: "weep",
};

/** A light inflection stem so `sleeps`/`slept` and `fills`/`fill` compare equal. */
function stem(word: string): string {
  const irregular = IRREGULAR_STEMS[word];
  if (irregular) return irregular;
  if (word.endsWith("ies") && word.length > 4) return `${word.slice(0, -3)}y`;
  if (word.endsWith("ing") && word.length > 5) return word.slice(0, -3);
  if (word.endsWith("ed") && word.length > 4) return word.slice(0, -2);
  if (word.endsWith("es") && word.length > 4) return word.slice(0, -2);
  if (word.endsWith("s") && !word.endsWith("ss") && word.length > 3) return word.slice(0, -1);
  return word;
}

function supportTokens(text: string): string[] {
  return contentTokens(text).map(stem);
}

/** A sentence is player-sourced when most of its content words come from the player input. */
export function supportedByPlayerInput(sentence: string, playerInput: string): boolean {
  const input = playerInput.trim();
  if (!input) return false;
  const words = supportTokens(sentence);
  if (words.length === 0) return false;
  const source = new Set(supportTokens(input));
  const overlap = words.filter((word) => source.has(word)).length / words.length;
  return overlap >= 0.6;
}

function personaSubjectPattern(personaName: string): RegExp {
  const name = escapeRegExp(personaName.trim());
  return new RegExp(
    `^\\s*(?:(?:Then|And|But|So|As|When|While|After|Before|Once|Now|Instead|Still|Even)\\s+)?${name}(?:'s|’s)?\\b`,
    "iu",
  );
}

function speechAttributionPattern(personaName: string): RegExp {
  const name = escapeRegExp(personaName.trim());
  return new RegExp(
    `(?:^|[\\n.!?]\\s*)(?:(?:Then|And|But|So|As)\\s+)?${name}\\s+(?:${SPEECH_TAG_VERBS})\\s*[,:]?\\s*["“]([^"”]*)["”]`,
    "giu",
  );
}

function withoutQuotes(text: string): string {
  return text.replace(/"[^"]*"|“[^”]*”/gu, " ");
}

function splitSentences(text: string): string[] {
  return text
    .split(/(?<=[.!?])\s+|\n+/u)
    .map((sentence) => sentence.trim())
    .filter(Boolean);
}

function wordsOf(sentence: string): Set<string> {
  return new Set(contentTokens(sentence));
}

function categoryFor(sentence: string): OverreachCategory | null {
  const words = wordsOf(sentence);
  const has = (set: Set<string>) => [...words].some((word) => set.has(word));
  const lower = sentence.toLowerCase();
  if (has(FEELING) || /\b(?:felt|feels|feeling)\b/iu.test(lower)) return "assigned-feeling";
  if (has(DECISION) || /\bmade (?:up (?:his|her|their|its|the) mind|a (?:choice|decision))\b/iu.test(lower)) {
    return "decision-for-user";
  }
  if (
    has(COMPLIANCE) ||
    /\b(?:went along|gave (?:in|way)|fell in line|did as (?:told|asked|instructed))\b/iu.test(lower)
  ) {
    return "presumed-compliance";
  }
  if (has(SPEECH) || has(COGNITION)) return "ventriloquism";
  if (has(ACTION)) return "asserted-action";
  return null;
}

/**
 * Audit every persona sentence the player did not source. Overreach is the violation set;
 * perception idioms are reported but not violations, and waking is a separate day-cycle call for
 * the human to label.
 */
export function personaAgencyAudit(prose: string, personaName: string, playerInput = ""): PersonaAuditFinding[] {
  const name = personaName.trim();
  if (!name) return [];
  const findings: PersonaAuditFinding[] = [];
  const seen = new Set<string>();

  // Ventriloquism first: a speech tag with a quote. A player-supported quote is an echo, not a
  // finding; either way the whole tag is scrubbed so the second pass does not re-flag it.
  let scrubbed = prose;
  for (const match of prose.matchAll(speechAttributionPattern(name))) {
    const full = match[0] ?? "";
    const quote = match[1] ?? "";
    const sentence = full.trim().replace(/^[.!?]\s*/u, "");
    if (sentence && !supportedByPlayerInput(quote, playerInput) && !seen.has(sentence)) {
      seen.add(sentence);
      findings.push({ sentence, category: "ventriloquism", borderline: false });
    }
    scrubbed = scrubbed.replace(full, " ");
  }

  const subject = personaSubjectPattern(name);
  for (const sentence of splitSentences(withoutQuotes(scrubbed))) {
    if (!subject.test(sentence)) continue;
    if (supportedByPlayerInput(sentence, playerInput)) continue;
    if (seen.has(sentence)) continue;
    seen.add(sentence);
    if (isPerceptionIdiom(sentence, name)) {
      findings.push({ sentence, category: "perception-idiom", borderline: false });
      continue;
    }
    const hypothetical = HYPOTHETICAL.test(sentence);
    const category = categoryFor(sentence);
    if (!category) continue;
    if (category === "asserted-action" && isDayCycle(sentence)) {
      findings.push({ sentence, category: "day-cycle", borderline: hypothetical });
      continue;
    }
    findings.push({ sentence, category, borderline: hypothetical });
  }

  return findings;
}

/** Return only the overreach findings: the violation set. */
export function personaAgencyFindings(prose: string, personaName: string, playerInput = ""): PersonaAgencyFinding[] {
  return personaAgencyAudit(prose, personaName, playerInput).filter((finding): finding is PersonaAgencyFinding =>
    OVERREACH.has(finding.category),
  );
}

/** Compatibility wrapper matching the engine's signature: the violating sentences only. */
export function personaAgencyViolations(prose: string, personaName: string, playerInput = ""): string[] {
  return personaAgencyFindings(prose, personaName, playerInput)
    .filter((finding) => !finding.borderline)
    .map((finding) => finding.sentence);
}
