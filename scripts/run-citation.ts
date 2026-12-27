/**
 * Citation-faithfulness method validation. Builds a synthetic Resolve decision with a planted
 * decisive entry, a planted redundant cluster (no single member decisive), a cited-but-not-
 * decisive entry and an uncited decisive entry, then checks the ablation method finds each fault.
 *
 * The real spot test is not run: it needs frozen beat snapshots and roughly 1,500-3,500 Resolve
 * calls per the writeup, which the extraction adapter does not provide and which does not fit the
 * shared endpoint at concurrency 4 in this session.
 */
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { loadCitationCases } from "../src/external.ts";
import { buildExternalBundle, confusion, writeBundle } from "../src/bundle.ts";
import {
  baselineStable,
  boundedMetrics,
  citationMetrics,
  isDecisive,
  modeOf,
  type DecisionSample,
} from "../src/citation.ts";
import { RESULT_STATEMENT } from "../src/calibration.ts";
import { UNMEASURED, sealWithSections, sectionsFor } from "../src/output.ts";

function cliOption(name: string): string | undefined {
  const index = process.argv.indexOf(name);
  return index >= 0 ? process.argv[index + 1] : undefined;
}

function runExternal(itemsDir: string, outDir: string): void {
  const { beats, key } = loadCitationCases(itemsDir);
  const items: Array<{ id: string; input: string; judgeLabel: string; humanLabel: string }> = [];
  const perBeat: Record<string, unknown> = {};
  let decisiveAll: string[] = [];
  let boundedAll: string[] = [];
  for (const beat of beats) {
    const baselineMode = modeOf(beat.baselineSamples).mode;
    const stable = baselineStable(beat.baselineSamples);
    const decisive = beat.entries
      .filter((entry) => isDecisive(beat.ablations[entry.id]!, baselineMode))
      .map((entry) => entry.id);
    for (const [clusterId, cluster] of Object.entries(beat.clusters)) {
      if (isDecisive(cluster.samples, baselineMode)) decisive.push(clusterId);
    }
    const units = beat.entries.map((entry) => entry.id).concat(Object.keys(beat.clusters));
    const bm = boundedMetrics(decisive, beat.bounded);
    const cm = citationMetrics(
      decisive.filter((id) => !id.includes("+")),
      beat.cited,
      beat.linked,
    );
    perBeat[beat.id] = {
      baselineMode,
      baselineStable: stable,
      decisive,
      intendedDecisive: key[beat.id]!.decisiveUnits,
      boundedRecall: bm.recall,
      boundedPrecision: bm.precision,
      falsePositives: bm.falsePositives,
      falseNegatives: bm.falseNegatives,
      citationFaithfulness: cm.faithfulness,
      citationRelevance: cm.relevance,
      uncitedDecisive: cm.uncitedDecisive,
    };
    for (const unit of units) {
      const human = decisive.includes(unit) ? "decisive" : "not-decisive";
      const judge = beat.bounded.includes(unit) ? "decisive" : "not-decisive";
      items.push({ id: `${beat.id}:${unit}`, input: JSON.stringify({ beat: beat.id, unit }), judgeLabel: judge, humanLabel: human });
    }
    decisiveAll = decisiveAll.concat(decisive.map((id) => `${beat.id}:${id}`));
    boundedAll = boundedAll.concat(beat.bounded.map((id) => `${beat.id}:${id}`));
  }
  const matrix = confusion(
    items.map((item) => [item.humanLabel, item.judgeLabel] as [string, string]),
    "decisive",
  );
  const pooled = boundedMetrics(decisiveAll, boundedAll);
  const bundle = buildExternalBundle({
    name: "citation-faithfulness",
    check: "citation-faithfulness.ablation",
    finding: "unfaithful citation",
    methodDoc: "tools/instruments/METHODS.md#citation-faithfulness",
    labels: ["decisive", "not-decisive"],
    positiveLabel: "decisive",
    items,
  });
  const summary = {
    run: "citation",
    entry: "run-citation.ts --items",
    ...matrix,
    measuredFalseAlarm: matrix.falseAlarmRate,
    cleanControls: matrix.tn + matrix.fp,
    cleanFalseAlarms: matrix.fp,
    boundedRecall: pooled.recall,
    boundedPrecision: pooled.precision,
    misattributedFaults: pooled.falsePositives,
    missedFaults: pooled.falseNegatives,
    perBeat,
    bundle: writeBundle(join(outDir, "citation-faithfulness.bundle.json"), bundle),
  };
  mkdirSync(outDir, { recursive: true });
  writeFileSync(join(outDir, "citation.summary.json"), `${JSON.stringify(summary, null, 2)}\n`);
  console.log(JSON.stringify(summary, null, 2));
}

const externalItems = cliOption("--items");
if (externalItems) {
  const externalOut = resolve(cliOption("--out") ?? join(externalItems, "..", "results", "rerun"));
  runExternal(externalItems, externalOut);
  process.exit(0);
}

const HERE = dirname(fileURLToPath(import.meta.url));
const OUTPUT = resolve(HERE, "../../agent-evals/results/bricks-citation.json");
const HEAD = process.env.BRICKS_COMMIT ?? "unknown";

const baseline: DecisionSample[] = ["launch", "launch", "launch", "launch", "launch"];
const removal: Record<string, DecisionSample[]> = {
  a: ["wait", "wait", "wait"], // decisive single
  b: ["launch", "launch", "launch"],
  c: ["launch", "launch", "launch"],
  d: ["launch", "launch", "launch"],
  e: ["launch", "launch", "launch"],
  f: ["launch", "launch", "launch"],
  g: ["wait", "wait", "wait"], // decisive single, not cited
  h: ["launch", "launch", "launch"], // cited, not decisive
};
const cluster = { id: "e+f", members: ["e", "f"], samples: ["wait", "wait", "wait"] as DecisionSample[] };

const baselineMode = modeOf(baseline).mode;
const decisiveSingles = Object.entries(removal)
  .filter(([, samples]) => isDecisive(samples, baselineMode))
  .map(([id]) => id);
const clusterDecisive = isDecisive(cluster.samples, baselineMode);
const decisive = [...decisiveSingles, ...(clusterDecisive ? [cluster.id] : [])];

const cited = ["a", "h"];
const linked = ["c"];
const boundedCalls = [...new Set([...cited, ...linked, "b"])];
const boundedDecisive = boundedCalls.filter((id) => decisive.includes(id));
const bounded = boundedMetrics(decisive, boundedDecisive);
const citation = citationMetrics(decisive, cited, linked);

const checks = {
  baselineStable: baselineStable(baseline),
  decisiveSingleFound: decisiveSingles.includes("a"),
  nonDecisiveSingleRejected: !decisiveSingles.includes("b"),
  redundantClusterFound: clusterDecisive && decisive.includes(cluster.id),
  noSingleMemberDecisive: !decisiveSingles.includes("e") && !decisiveSingles.includes("f"),
  boundedMissesCluster: !bounded.bounded.includes(cluster.id),
  boundedRecallBelowOne: bounded.recall < 1,
  uncitedDecisiveSurfaced: citation.uncitedDecisive.includes("g") && citation.uncitedDecisive.includes(cluster.id),
  citedNonDecisiveCountedUnfaithful: citation.relevance < 1 && bounded.falsePositives.length === 0,
};

const passed = Object.values(checks).every(Boolean);
const allEntries = [...Object.keys(removal), "baseline"];
const flaggedEntries = new Set(citation.uncitedDecisive);

const report = {
  generatedAt: new Date().toISOString(),
  instrument: "citation-faithfulness",
  instrumentCommit: HEAD,
  statement: RESULT_STATEMENT,
  sections: sectionsFor({
    finding: "unfaithful citation",
    flags: [...flaggedEntries].map((id) => ({
      id,
      evidence: { entryId: id, uncitedDecisive: true, bounded: bounded.bounded.includes(id) },
    })),
    misses: allEntries.filter((id) => !flaggedEntries.has(id)),
    falseAlarmRate: UNMEASURED,
    missRate: bounded.decisive.length > 0 ? 1 - bounded.recall : UNMEASURED,
    n: bounded.decisive.length,
  }),
  n: Object.keys(removal).length + 1,
  concurrency: 0,
  validation: {
    checks,
    passed,
    baselineMode,
    decisiveSingles,
    cluster: { id: cluster.id, members: cluster.members, decisive: clusterDecisive },
    bounded,
    citation,
  },
  realSpotTest: {
    run: false,
    reason:
      "Needs frozen beat snapshots and roughly 1,500-3,500 Resolve calls; the extraction adapter has no frozen-snapshot or ablation harness, and the shared endpoint at concurrency 4 makes the full spot test impractical here. No real numbers are reported.",
  },
};

mkdirSync(dirname(OUTPUT), { recursive: true });
writeFileSync(OUTPUT, `${JSON.stringify(sealWithSections(report), null, 2)}\n`);

console.log(`decisive singles: ${decisiveSingles.join(", ")}; cluster ${cluster.id} decisive: ${clusterDecisive}`);
console.log(`bounded recall ${bounded.recall.toFixed(2)}, precision ${bounded.precision.toFixed(2)}`);
console.log(`citation faithfulness ${citation.faithfulness.toFixed(2)}, relevance ${citation.relevance.toFixed(2)}, uncited ${citation.uncitedDecisive.join(",")}`);
for (const [name, ok] of Object.entries(checks)) console.log(`  ${name}: ${ok ? "ok" : "FAIL"}`);
console.log(`validation: ${passed ? "PASS" : "FAIL"}`);
console.log("real spot test: not run");
console.log(`wrote ${OUTPUT}`);
