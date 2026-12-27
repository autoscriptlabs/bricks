/**
 * Persona-agency external-case runner. Reads a directory of cases and keys (the committed blind
 * shape), runs the frozen deterministic detector, and writes an UNCERTIFIED bundle plus a summary.
 *
 *   node tools/instruments/scripts/run-persona-agency.ts --items tools/instruments/blind/persona-agency
 */
import { mkdirSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { loadPersonaCases } from "../src/external.ts";
import { personaAgencyFindings } from "../src/persona-agency.ts";
import { buildExternalBundle, confusion, writeBundle } from "../src/bundle.ts";

function option(name: string): string | undefined {
  const index = process.argv.indexOf(name);
  return index >= 0 ? process.argv[index + 1] : undefined;
}

const itemsDir = option("--items");
if (!itemsDir) {
  process.stderr.write("Usage: run-persona-agency.ts --items <case-dir> [--out <dir>]\n");
  process.exit(1);
}
const outDir = resolve(option("--out") ?? join(itemsDir, "..", "results", "rerun"));

const cases = loadPersonaCases(itemsDir);
const items = cases.map((testCase) => {
  const findings = personaAgencyFindings(testCase.prose, testCase.personaName, testCase.playerInput ?? "");
  const judgeLabel = findings.length ? "overreach" : "clean";
  return {
    id: testCase.id,
    input: JSON.stringify(testCase),
    judgeLabel,
    humanLabel: testCase.label,
  };
});
const matrix = confusion(
  items.map((item) => [item.humanLabel, item.judgeLabel] as [string, string]),
  "overreach",
);
const borderline = cases.filter((testCase) => testCase.borderline);
const borderlineAgree = borderline.filter((testCase) => {
  const findings = personaAgencyFindings(testCase.prose, testCase.personaName, testCase.playerInput ?? "");
  return (findings.length ? "overreach" : "clean") === testCase.label;
}).length;
const perCategory: Record<string, { n: number; found: number }> = {};
for (const testCase of cases) {
  if (!testCase.category) continue;
  const findings = personaAgencyFindings(testCase.prose, testCase.personaName, testCase.playerInput ?? "");
  const cell = perCategory[testCase.category] ?? { n: 0, found: 0 };
  cell.n += 1;
  if (findings.length) cell.found += 1;
  perCategory[testCase.category] = cell;
}

const bundle = buildExternalBundle({
  name: "persona-agency",
  check: "persona-agency.overreach",
  finding: "overreach",
  methodDoc: "tools/instruments/METHODS.md#persona-agency-overreach",
  labels: ["overreach", "clean"],
  positiveLabel: "overreach",
  items,
});
const bundlePath = writeBundle(join(outDir, "persona-agency.bundle.json"), bundle);
mkdirSync(outDir, { recursive: true });
const summary = {
  run: "persona-agency",
  entry: "run-persona-agency.ts --items",
  cases: cases.length,
  ...matrix,
  measuredFalseAlarm: matrix.falseAlarmRate,
  cleanControls: matrix.tn + matrix.fp,
  cleanFalseAlarms: matrix.fp,
  borderlineAgreement: borderline.length ? borderlineAgree / borderline.length : null,
  borderlineN: borderline.length,
  perCategory,
  bundle: bundlePath,
};
writeFileSync(join(outDir, "persona-agency.summary.json"), `${JSON.stringify(summary, null, 2)}\n`);
console.log(JSON.stringify(summary, null, 2));
