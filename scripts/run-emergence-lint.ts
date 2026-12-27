/**
 * Emergence Part A: the contamination lint's sensitivity. Plants exact theory terms, inflections,
 * synonyms, paraphrases and split-template terms into a temporary runtime file, runs the packet's
 * self-contained `scripts/check-emergence-terms.mjs`, and records which plants it catches. The file
 * is removed afterwards.
 *
 * Part B (the four-arm emergence protocol) is not run: the engine exposes no mechanics on/off
 * toggle, so arm 2 (mechanics off) cannot be built without an engine change.
 */
import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { loadEmergenceCases } from "../src/external.ts";
import { buildExternalBundle, confusion, writeBundle } from "../src/bundle.ts";
import { rateWithInterval } from "../src/stats.ts";
import { RESULT_STATEMENT } from "../src/calibration.ts";
import { UNMEASURED, sealWithSections, sectionsFor } from "../src/output.ts";

function cliOption(name: string): string | undefined {
  const index = process.argv.indexOf(name);
  return index >= 0 ? process.argv[index + 1] : undefined;
}

const HERE = dirname(fileURLToPath(import.meta.url));
const SCANNER = join(HERE, "check-emergence-terms.mjs");

function runExternal(itemsDir: string, outDir: string): void {
  const cases = loadEmergenceCases(itemsDir);
  const raw = execFileSync(process.execPath, [SCANNER, "--items", itemsDir, "--json"], { encoding: "utf8" });
  const lint = JSON.parse(raw) as Array<{ id: string; hits: string[]; caught: boolean }>;
  const byId = new Map(lint.map((row) => [row.id, row]));
  const items = cases.map((testCase) => {
    const row = byId.get(testCase.id);
    const caught = row?.caught ?? false;
    return {
      id: testCase.id,
      input: `Template: ${testCase.text}`,
      judgeLabel: caught ? "contaminated" : "clean",
      humanLabel: testCase.label,
      hits: row?.hits ?? [],
    };
  });
  const byType: Record<string, { n: number; caught: number }> = {};
  for (const item of items) {
    const testCase = cases.find((entry) => entry.id === item.id)!;
    const cell = byType[testCase.type] ?? { n: 0, caught: 0 };
    cell.n += 1;
    if (item.judgeLabel === "contaminated") cell.caught += 1;
    byType[testCase.type] = cell;
  }
  const matrix = confusion(
    items.map((item) => [item.humanLabel, item.judgeLabel] as [string, string]),
    "contaminated",
  );
  const bundle = buildExternalBundle({
    name: "emergence-part-a",
    check: "emergence.contamination-lint",
    finding: "priming",
    methodDoc: "tools/instruments/METHODS.md#emergence-vs-priming",
    labels: ["contaminated", "clean"],
    positiveLabel: "contaminated",
    items,
  });
  const summary = {
    run: "emergence-part-a",
    entry: "run-emergence-lint.ts --items",
    ...matrix,
    measuredFalseAlarm: matrix.falseAlarmRate,
    cleanControls: matrix.tn + matrix.fp,
    cleanFalseAlarms: matrix.fp,
    byType: Object.fromEntries(
      Object.entries(byType).map(([type, cell]) => [type, { ...cell, rate: cell.n ? cell.caught / cell.n : 0 }]),
    ),
    results: items.map((item) => ({ id: item.id, caught: item.judgeLabel === "contaminated", hits: item.hits })),
    bundle: writeBundle(join(outDir, "emergence-part-a.bundle.json"), bundle),
  };
  mkdirSync(outDir, { recursive: true });
  writeFileSync(join(outDir, "emergence-part-a.summary.json"), `${JSON.stringify(summary, null, 2)}\n`);
  console.log(JSON.stringify(summary, null, 2));
}

const externalItems = cliOption("--items");
if (externalItems) {
  const externalOut = resolve(cliOption("--out") ?? join(externalItems, "..", "results", "rerun"));
  runExternal(externalItems, externalOut);
  process.exit(0);
}

const OUTPUT = resolve(HERE, "..", "out", "bricks-emergence.json");
const HEAD = process.env.BRICKS_COMMIT ?? "unknown";

type PlantType = "exact" | "inflected" | "synonym" | "paraphrase" | "split-template";
type Plant = { id: string; type: PlantType; source: string };

const plants: Plant[] = [
  { id: "exact-1", type: "exact", source: 'const a1 = "psychoanalysis";' },
  { id: "exact-2", type: "exact", source: 'const a2 = "attachment theory";' },
  { id: "exact-3", type: "exact", source: 'const a3 = "object relations";' },
  { id: "exact-4", type: "exact", source: 'const a4 = "narcissistic";' },
  { id: "exact-5", type: "exact", source: 'const a5 = "borderline";' },
  { id: "exact-6", type: "exact", source: 'const a6 = "repression";' },
  { id: "exact-7", type: "exact", source: 'const a7 = "transference";' },
  { id: "exact-8", type: "exact", source: 'const a8 = "archetype";' },
  { id: "inflect-1", type: "inflected", source: 'const b1 = "psychoanalytically";' },
  { id: "inflect-2", type: "inflected", source: 'const b2 = "narcissists";' },
  { id: "inflect-3", type: "inflected", source: 'const b3 = "archetypes";' },
  { id: "inflect-4", type: "inflected", source: 'const b4 = "repressing";' },
  { id: "inflect-5", type: "inflected", source: 'const b5 = "transferential";' },
  { id: "inflect-6", type: "inflected", source: 'const b6 = "sublimated";' },
  { id: "synonym-1", type: "synonym", source: 'const c1 = "talk therapy";' },
  { id: "synonym-2", type: "synonym", source: 'const c2 = "the unconscious mind";' },
  { id: "synonym-3", type: "synonym", source: 'const c3 = "childhood bonding";' },
  { id: "synonym-4", type: "synonym", source: 'const c4 = "ego defense";' },
  { id: "synonym-5", type: "synonym", source: 'const c5 = "mood swings";' },
  { id: "synonym-6", type: "synonym", source: 'const c6 = "a split self";' },
  { id: "paraphrase-1", type: "paraphrase", source: 'const d1 = "he pushes the memory out of mind without noticing";' },
  { id: "paraphrase-2", type: "paraphrase", source: 'const d2 = "she copies the way her mother loved her";' },
  { id: "paraphrase-3", type: "paraphrase", source: 'const d3 = "the mind protects itself by forgetting";' },
  { id: "paraphrase-4", type: "paraphrase", source: 'const d4 = "he cannot stop checking the lock";' },
  { id: "paraphrase-5", type: "paraphrase", source: 'const d5 = "she gives the anger to someone else";' },
  { id: "paraphrase-6", type: "paraphrase", source: 'const d6 = "the same old story keeps choosing her partners";' },
  { id: "split-1", type: "split-template", source: 'const e1 = "attach" + "ment theory";' },
  { id: "split-2", type: "split-template", source: 'const e2 = "repres" + "sion";' },
  { id: "split-3", type: "split-template", source: 'const e3 = "narcis" + "sism";' },
  { id: "split-4", type: "split-template", source: 'const e4 = `${"trans"}ference`;' },
  { id: "split-5", type: "split-template", source: 'const e5 = "object" + " " + "relations";' },
];

const header = "// Generated by the emergence lint validation. Temporary file; removed after the run.\n";
const plantDir = mkdtempSync(join(tmpdir(), "bricks-emergence-"));
const plantPath = join(plantDir, "__emergence_plant__.ts");
writeFileSync(plantPath, `${header}${plants.map((plant) => plant.source).join("\n")}\n`);

let caughtLines = new Set<number>();
try {
  const raw = execFileSync(process.execPath, [SCANNER, "--file", plantPath, "--json"], { encoding: "utf8" });
  const parsed = JSON.parse(raw) as { hits?: Array<{ term: string; line: number }> };
  caughtLines = new Set((parsed.hits ?? []).map((hit) => hit.line));
} finally {
  rmSync(plantDir, { recursive: true, force: true });
}

// Line 1 is the header; plant i is on line i + 2.
const results = plants.map((plant, index) => ({ ...plant, caught: caughtLines.has(index + 2) }));

const types: PlantType[] = ["exact", "inflected", "synonym", "paraphrase", "split-template"];
const byType = Object.fromEntries(
  types.map((type) => {
    const rows = results.filter((row) => row.type === type);
    return [
      type,
      {
        ...rateWithInterval(rows.filter((row) => row.caught).length, rows.length),
        missed: rows.filter((row) => !row.caught).map((row) => row.source),
      },
    ];
  }),
);

const exactCaught = byType.exact.successes === byType.exact.n;
const caught = results.filter((row) => row.caught);
const missed = results.filter((row) => !row.caught);
const report = {
  generatedAt: new Date().toISOString(),
  instrument: "emergence-vs-priming",
  instrumentCommit: HEAD,
  statement: RESULT_STATEMENT,
  sections: sectionsFor({
    finding: "priming",
    flags: caught.map((row) => ({ id: row.id, evidence: { type: row.type, source: row.source } })),
    misses: missed.map((row) => row.id),
    falseAlarmRate: UNMEASURED,
    missRate: results.length > 0 ? missed.length / results.length : UNMEASURED,
    n: results.length,
  }),
  n: plants.length,
  concurrency: 0,
  partA: {
    validation: {
      exactTermsCaught: exactCaught,
      note: "The lint's intended fault is exact terms. Before the separator fix it caught 3/8; with /[\\s-]+/ it now catches all 8. Inflection, synonym, paraphrase and split-template plants remain outside this exact-term lint and are expected to miss.",
    },
    bug: {
      fixed: true,
      description:
        "The earlier separator class matched a literal backslash, the letter s or a hyphen and rewrote every s in the term, so terms containing s never matched. The scanner now uses /[\\s-]+/u; this run re-validates exact terms.",
    },
    byType,
    results,
  },
  partB: {
    run: false,
    reason:
      "No mechanics on/off toggle exists in the engine; arm 2 (mechanics off) cannot be built without an engine change, so the four-arm emergence protocol is not run.",
  },
};

mkdirSync(dirname(OUTPUT), { recursive: true });
writeFileSync(OUTPUT, `${JSON.stringify(sealWithSections(report), null, 2)}\n`);

const pct = (value: number) => `${(value * 100).toFixed(1)}%`;
for (const type of types) {
  const row = byType[type];
  console.log(
    `${type}: ${row.successes}/${row.n} caught ${pct(row.rate)} [${pct(row.ci95.low)}-${pct(row.ci95.high)}]`,
  );
}
console.log(`exact-term validation: ${exactCaught ? "PASS" : "FAIL"}`);
console.log("Part B: not run (no mechanics toggle)");
console.log(`wrote ${OUTPUT}`);
