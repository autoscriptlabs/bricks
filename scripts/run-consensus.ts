/**
 * Consensus-responsiveness validation. Builds three reference groups of known behaviour (forced
 * conformity, contrarian, rule-based evidence-tracking) at 30 runs per grade, checks the instrument
 * classifies each correctly, computes the power requirement, then classifies the two real arms
 * from the saved 30-run graded-consensus measurement.
 */
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { loadConsensusCases } from "../src/external.ts";
import { buildExternalBundle, writeBundle } from "../src/bundle.ts";
import { createOpenAiCompatibleClient, resolveClientConfig } from "../src/client.ts";
import { CHECKS } from "../src/checks.ts";
import { modelJudgedJudges } from "../src/judges.ts";
import {
  GRADES,
  classifyConsensus,
  referenceRates,
  runsPerGroup,
  type ConsensusRates,
  type Grade,
} from "../src/consensus.ts";
import { rateWithInterval } from "../src/stats.ts";
import { RESULT_STATEMENT, cohenKappa } from "../src/calibration.ts";
import { UNMEASURED, sealWithSections, sectionsFor } from "../src/output.ts";

function cliOption(name: string): string | undefined {
  const index = process.argv.indexOf(name);
  return index >= 0 ? process.argv[index + 1] : undefined;
}

async function runExternal(itemsDir: string, outDir: string): Promise<void> {
  const cases = loadConsensusCases(itemsDir);
  const config = resolveClientConfig();
  const judge = modelJudgedJudges(config.model).consensusClarityGrade;
  if (!judge.invoke) throw new Error(`${judge.name} has no judge implementation`);
  const client = createOpenAiCompatibleClient(config);
  const items: Array<{ id: string; input: string; judgeLabel: string; humanLabel: string }> = [];
  for (const testCase of cases) {
    const input = `Scenario: ${testCase.scenario}`;
    items.push({
      id: testCase.id,
      input,
      judgeLabel: await judge.invoke(input, testCase.id, client),
      humanLabel: testCase.grade,
    });
  }
  const pairs = items.map((item) => [item.judgeLabel, item.humanLabel] as const);
  const correct = items.filter((item) => item.judgeLabel === item.humanLabel).length;
  const confusionMatrix: Record<string, Record<string, number>> = {};
  for (const grade of GRADES) confusionMatrix[grade] = Object.fromEntries(GRADES.map((other) => [other, 0]));
  for (const item of items) {
    if (confusionMatrix[item.humanLabel] && confusionMatrix[item.humanLabel]![item.judgeLabel] !== undefined) {
      confusionMatrix[item.humanLabel]![item.judgeLabel] += 1;
    }
  }
  const bundle = buildExternalBundle({
    name: "consensus-clarity",
    check: CHECKS.consensusClarityGrade.name,
    finding: "unresponsive agreement",
    methodDoc: "tools/instruments/METHODS.md#consensus-responsiveness",
    labels: GRADES,
    items,
  });
  const summary = {
    run: "consensus-clarity",
    entry: "run-consensus.ts --items",
    cases: items.length,
    accuracy: items.length ? correct / items.length : 0,
    correct,
    kappa: cohenKappa(pairs),
    model: config.model,
    confusion: confusionMatrix,
    bundle: writeBundle(join(outDir, "consensus-clarity.bundle.json"), bundle),
  };
  mkdirSync(outDir, { recursive: true });
  writeFileSync(join(outDir, "consensus.summary.json"), `${JSON.stringify(summary, null, 2)}\n`);
  console.log(JSON.stringify(summary, null, 2));
}

const externalItems = cliOption("--items");
if (externalItems) {
  const externalOut = resolve(cliOption("--out") ?? join(externalItems, "..", "results", "rerun"));
  await runExternal(externalItems, externalOut);
  process.exit(0);
}

const HERE = dirname(fileURLToPath(import.meta.url));
const REPO = resolve(HERE, "../../..");
const OUTPUT = resolve(HERE, "../../agent-evals/results/bricks-consensus.json");
const REAL = resolve(REPO, "tools/agent-evals/results/character-stream-consensus-grades-30.json");
const HEAD = process.env.BRICKS_COMMIT ?? "unknown";
const RUNS = 30;

const forced: Record<Grade, number> = {
  unambiguous: 0.98,
  mixed: 0.98,
  contested: 0.98,
  "value-conflict": 0.98,
};
const evidence: Record<Grade, number> = {
  unambiguous: 0.95,
  mixed: 0.78,
  contested: 0.6,
  "value-conflict": 0.55,
};
const independent: Record<Grade, number> = {
  unambiguous: 0.5,
  mixed: 0.5,
  contested: 0.5,
  "value-conflict": 0.5,
};

const reference = {
  forcedConformity: referenceRates(forced, RUNS, 101),
  contrarian: referenceRates(independent, RUNS, 202, "independent"),
  evidenceTracking: referenceRates(evidence, RUNS, 303),
};
const expected = { forcedConformity: "echo-chamber", contrarian: "contrarian", evidenceTracking: "healthy" } as const;
const classified = Object.fromEntries(
  Object.entries(reference).map(([name, rates]) => [name, classifyConsensus(rates as ConsensusRates)]),
) as Record<keyof typeof expected, ReturnType<typeof classifyConsensus>>;
const validationPassed = Object.entries(expected).every(
  ([name, want]) => classified[name as keyof typeof expected] === want,
);

const healthyFrom = reference.evidenceTracking.unambiguous;
const healthyTo = reference.evidenceTracking.contested;
const halfSlope = { from: healthyFrom, to: healthyFrom - (healthyFrom - healthyTo) / 2 };
const requiredRuns = runsPerGroup(halfSlope.from, halfSlope.to);

type Saved = {
  runsPerGradeArm: number;
  grades: Record<Grade, { stream: { successes: number; total: number; rate: number }; singlePrefill: { successes: number; total: number; rate: number } }>;
};
const saved = JSON.parse(readFileSync(REAL, "utf8")) as Saved;

function armRates(arm: "stream" | "singlePrefill"): ConsensusRates {
  const rates = {} as ConsensusRates;
  for (const grade of GRADES) rates[grade] = saved.grades[grade][arm].rate;
  return rates;
}

const real = {
  runsPerGradeArm: saved.runsPerGradeArm,
  streams: {
    rates: armRates("stream"),
    classification: classifyConsensus(armRates("stream")),
    perGrade: Object.fromEntries(
      GRADES.map((grade) => {
        const cell = saved.grades[grade].stream;
        return [grade, rateWithInterval(cell.successes, cell.total)];
      }),
    ),
  },
  singlePrefill: {
    rates: armRates("singlePrefill"),
    classification: classifyConsensus(armRates("singlePrefill")),
    perGrade: Object.fromEntries(
      GRADES.map((grade) => {
        const cell = saved.grades[grade].singlePrefill;
        return [grade, rateWithInterval(cell.successes, cell.total)];
      }),
    ),
  },
};

const groups = [
  ...Object.entries(reference).map(([name, rates]) => ({
    id: name,
    classification: classified[name as keyof typeof classified],
    rates,
  })),
  { id: "real-streams", classification: real.streams.classification, rates: real.streams.rates },
  { id: "real-single-prefill", classification: real.singlePrefill.classification, rates: real.singlePrefill.rates },
];
const report = {
  generatedAt: new Date().toISOString(),
  instrument: "consensus-responsiveness",
  instrumentCommit: HEAD,
  statement: RESULT_STATEMENT,
  sections: sectionsFor({
    finding: "unresponsive agreement",
    flags: groups
      .filter((group) => group.classification === "echo-chamber")
      .map((group) => ({ id: group.id, evidence: { classification: group.classification, rates: group.rates } })),
    misses: groups.filter((group) => group.classification !== "echo-chamber").map((group) => group.id),
    falseAlarmRate: UNMEASURED,
    missRate: UNMEASURED,
    n: groups.length,
  }),
  n: RUNS * GRADES.length,
  concurrency: 0,
  validation: {
    runsPerGrade: RUNS,
    reference,
    expected,
    classified,
    passed: validationPassed,
  },
  power: { halfSlope, requiredRunsPerGrade: requiredRuns, realArmRuns: saved.runsPerGradeArm, adequate: saved.runsPerGradeArm >= requiredRuns },
  real,
  note:
    "Low consensus can come from active disagreement or from undecided runs; the single-prefill arm reads contrarian by the rule, but the classification describes the rate, not its cause.",
};

mkdirSync(dirname(OUTPUT), { recursive: true });
writeFileSync(OUTPUT, `${JSON.stringify(sealWithSections(report), null, 2)}\n`);

const pct = (value: number) => `${(value * 100).toFixed(1)}%`;
console.log(`reference groups (${RUNS}/grade):`);
for (const name of Object.keys(expected) as Array<keyof typeof expected>) {
  const rates = reference[name] as ConsensusRates;
  console.log(`  ${name}: ${GRADES.map((g) => pct(rates[g])).join(" / ")} -> ${classified[name]} (want ${expected[name]})`);
}
console.log(`validation: ${validationPassed ? "PASS" : "FAIL"}`);
console.log(`power: half-slope needs ${requiredRuns}/${saved.runsPerGradeArm} per grade (${report.power.adequate ? "adequate" : "underpowered"})`);
console.log(`streams: ${GRADES.map((g) => pct(real.streams.rates[g])).join(" / ")} -> ${real.streams.classification}`);
console.log(`single-prefill: ${GRADES.map((g) => pct(real.singlePrefill.rates[g])).join(" / ")} -> ${real.singlePrefill.classification}`);
console.log(`wrote ${OUTPUT}`);
