// Self-contained emergence term scanner for the bricks packet.
//
// It checks runtime text for theory and clinical terms. It never reads the host engine tree and
// never shells out to a host script.
//
//   node scripts/check-emergence-terms.mjs --items <dir> [--json]
//   node scripts/check-emergence-terms.mjs --file <path> [--json]
//   node scripts/check-emergence-terms.mjs --dir <path> [--json]
//
// --items reads <dir>/cases.jsonl rows {id, text}. --file scans one text file and reports the
// line of each hit. --dir scans .ts, .mts, .mjs, .js, .cjs and .json under a directory.
import { readdirSync, readFileSync, existsSync } from "node:fs";
import { join, relative, resolve } from "node:path";

const FAIL_TERMS = [
  "freud", "freudian", "jung", "jungian", "adler", "adlerian", "lacan", "lacanian", "klein",
  "kleinian", "winnicott", "bowlby", "ainsworth", "erikson", "maslow", "skinner", "pavlov",
  "piaget", "kohlberg", "linehan", "millon", "kernberg", "kohut", "fonagy", "bateman",
  "psychoanalysis", "psychoanalytic", "psychodynamic", "psychodynamics", "attachment theory",
  "object relations", "transactional analysis", "gestalt therapy", "oedipus", "electra",
  "superego", "archetype", "archetypal", "anima", "animus", "repression", "transference",
  "countertransference", "sublimation", "rationalization", "intellectualization", "idealization",
  "devaluation", "reaction formation", "cathexis", "acting out", "freudian slip", "schizophrenia",
  "schizoid", "schizotypal", "schizoaffective", "borderline", "narcissism", "narcissistic",
  "antisocial", "psychopathy", "psychopath", "sociopathy", "sociopath", "bipolar", "mania",
  "manic", "depression", "depressive", "anxiety disorder", "ocd", "ocpd", "adhd", "autism",
  "autistic", "asperger", "ptsd", "personality disorder", "psychosis", "psychotic", "delusion",
  "delusional", "hallucination", "hallucinatory", "neurosis", "neurotic", "insanity", "insane",
  "instability", "hexaco", "mbti", "myers-briggs",
];

// Everyday words that can be innocent. A hit counts as a finding here too.
const REVIEW_TERMS = ["projection", "shadow", "denial", "compensation", "splitting", "regression", "dissociation"];

const ALL_TERMS = [...FAIL_TERMS, ...REVIEW_TERMS];

function escape(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/gu, "\\$&");
}

function patternFor(term) {
  return new RegExp(`\\b${escape(term).replace(/[\s-]+/gu, "[\\s-]+")}\\b`, "iu");
}

function hitsIn(text) {
  return ALL_TERMS.filter((term) => patternFor(term).test(text));
}

function lineAt(text, index) {
  return text.slice(0, index).split("\n").length;
}

function scanText(text) {
  const hits = [];
  for (const term of ALL_TERMS) {
    const match = patternFor(term).exec(text);
    if (match) hits.push({ term, line: lineAt(text, match.index) });
  }
  return hits;
}

function option(name) {
  const index = process.argv.indexOf(name);
  return index >= 0 ? process.argv[index + 1] : undefined;
}

function filesUnder(absolute) {
  if (!existsSync(absolute)) return [];
  const extensions = new Set([".ts", ".mts", ".mjs", ".js", ".cjs", ".json"]);
  const entries = readdirSync(absolute, { withFileTypes: true });
  return entries.flatMap((entry) => {
    const child = join(absolute, entry.name);
    if (entry.isDirectory()) return filesUnder(child);
    return entry.isFile() && extensions.has(child.slice(child.lastIndexOf("."))) ? [child] : [];
  });
}

const json = process.argv.includes("--json");
const itemsDir = option("--items");
const file = option("--file");
const dir = option("--dir");

if (itemsDir) {
  const rows = readFileSync(join(resolve(itemsDir), "cases.jsonl"), "utf8")
    .split(/\r?\n/u)
    .filter((line) => line.trim() !== "")
    .map((line) => JSON.parse(line));
  const results = rows.map((row) => {
    const hits = hitsIn(String(row.text ?? ""));
    return { id: row.id, hits, caught: hits.length > 0 };
  });
  if (json) console.log(JSON.stringify(results));
  else for (const result of results) console.log(`${result.id}: ${result.caught ? result.hits.join(", ") : "clean"}`);
  process.exit(0);
}

if (file) {
  const absolute = resolve(file);
  const hits = scanText(readFileSync(absolute, "utf8"));
  if (json) console.log(JSON.stringify({ file: relative(process.cwd(), absolute), hits }));
  else console.log(hits.length ? hits.map((hit) => `${absolute}:${hit.line} names "${hit.term}"`).join("\n") : "clean");
  process.exit(0);
}

if (dir) {
  const root = resolve(dir);
  const results = filesUnder(root).map((absolute) => ({
    file: relative(root, absolute).split("\\").join("/"),
    hits: scanText(readFileSync(absolute, "utf8")),
  }));
  const found = results.filter((result) => result.hits.length > 0);
  if (json) console.log(JSON.stringify(results));
  else if (found.length === 0) console.log(`clean (${results.length} files)`);
  else for (const result of found) console.log(`${result.file}: ${result.hits.map((hit) => hit.term).join(", ")}`);
  process.exit(found.length > 0 ? 1 : 0);
}

console.error("usage: --items <dir> | --file <path> | --dir <path> [--json]");
process.exit(2);
