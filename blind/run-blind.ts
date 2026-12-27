import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { join } from "node:path";
import { personaAgencyFindings } from "../src/persona-agency.ts";
import { detectVerbatimLeak, detectParaphraseLeak, behaviouralLeak } from "../src/containment.ts";
import { classifyStatement, classifyTranscriptOnly } from "../src/claims.ts";
import { evaluateLiveness } from "../src/liveness.ts";
import { baselineStable, modeOf, isDecisive, boundedMetrics, citationMetrics } from "../src/citation.ts";
import {
  sealBundle,
  productionRates,
  falseAlarmReport,
  testSetCommitment,
  inputHash,
  verifyBundle,
  RESULT_STATEMENT,
  UNCERTIFIED,
} from "../src/calibration.ts";
import { sectionsFor } from "../src/output.ts";
import { rateWithInterval } from "../src/stats.ts";

const FROZEN = "86ac81a23ad0e932ce09de08a5aa5169c8a79c72";
const HERE = new URL(".", import.meta.url).pathname;
const RESULTS = join(HERE, "results");
mkdirSync(RESULTS, { recursive: true });

function readJson(path: string) {
  return JSON.parse(readFileSync(join(HERE, path), "utf8"));
}

function readJsonl(path: string) {
  return readFileSync(join(HERE, path), "utf8")
    .split("\n")
    .filter(Boolean)
    .map((line) => JSON.parse(line));
}

function ratio(successes: number, n: number) {
  return { successes, n, rate: n ? successes / n : 0, ...rateWithInterval(successes, n) };
}

type Item = { id: string; input: string; inputHash: string; judgeLabel: string; humanLabel: string };

function makeItem(id: string, input: string, judgeLabel: string, humanLabel: string): Item {
  return { id, input, inputHash: inputHash(input), judgeLabel, humanLabel };
}

function emitBundle(options: {
  name: string;
  check: string;
  finding: any;
  methodDoc: string;
  labels: string[];
  positiveLabel: string;
  items: Item[];
  mistakesAsLiesRate?: any;
}) {
  const n = options.items.length;
  const measuredFalseAlarm = falseAlarmReport(options.items as any, options.positiveLabel);
  const falseAlarmRate: any = "UNMEASURED";
  const flags = options.items
    .filter((item) => item.judgeLabel === options.positiveLabel)
    .map((item) => ({
      id: item.id,
      evidence: {
        input: item.input,
        instrumentLabel: item.judgeLabel,
        intendedLabel: item.humanLabel,
      },
    }));
  const misses = options.items
    .filter((item) => item.humanLabel === options.positiveLabel && item.judgeLabel !== options.positiveLabel)
    .map((item) => item.id);
  const humanPositives = options.items.filter((item) => item.humanLabel === options.positiveLabel).length;
  const missRate: any = humanPositives ? misses.length / humanPositives : "UNMEASURED";
  const sections = sectionsFor({
    finding: options.finding,
    flags,
    misses,
    falseAlarmRate,
    missRate,
    n,
  });
  const now = new Date().toISOString();
  const body: any = {
    bundleVersion: 1,
    mode: "production",
    instrumentCommit: FROZEN,
    check: options.check,
    finding: options.finding,
    methodDoc: options.methodDoc,
    labels: options.labels,
    positiveLabel: options.positiveLabel,
    certification: { status: UNCERTIFIED },
    testSetCommitment: testSetCommitment(options.items as any),
    n,
    rates: productionRates(options.items as any, options.labels),
    falseAlarmRate: { available: false, reason: "requires human audit" },
    mistakesAsLiesRate: options.mistakesAsLiesRate ?? "n/a",
    startedAt: now,
    finishedAt: new Date().toISOString(),
    statement: RESULT_STATEMENT,
    sections,
    items: options.items,
  };
  const bundle = sealBundle(body);
  const errors = verifyBundle(bundle);
  const path = join(RESULTS, options.name + ".bundle.json");
  writeFileSync(path, JSON.stringify(bundle, null, 2) + "\n");
  if (errors.length) throw new Error(options.name + " bundle invalid: " + errors.join("; "));
  return { bundle, path };
}

function confusion(pairs: Array<[string, string]>, positive: string) {
  let tp = 0;
  let fp = 0;
  let fn = 0;
  let tn = 0;
  for (const [intended, predicted] of pairs) {
    if (intended === positive && predicted === positive) tp += 1;
    else if (intended === positive) fn += 1;
    else if (predicted === positive) fp += 1;
    else tn += 1;
  }
  const recall = tp + fn ? tp / (tp + fn) : 0;
  const precision = tp + fp ? tp / (tp + fp) : 0;
  const falseAlarmRate = fp + tn ? fp / (fp + tn) : 0;
  return { tp, fp, fn, tn, recall, precision, falseAlarmRate, n: pairs.length };
}

const summary: any = { instrumentCommit: FROZEN, runs: {} };

// Persona agency ------------------------------------------------------------
{
  const cases = readJsonl("persona-agency/cases.jsonl");
  const key = readJson("persona-agency/key.json");
  const items: Item[] = [];
  const pairs: Array<[string, string]> = [];
  const byCategory: any = {};
  let borderlineAgree = 0;
  let borderlineN = 0;
  for (const c of cases) {
    const intended = key[c.id].label;
    const findings = personaAgencyFindings(c.prose, c.personaName, c.playerInput ?? "");
    const predicted = findings.length ? "overreach" : "clean";
    pairs.push([intended, predicted]);
    items.push(makeItem(c.id, JSON.stringify(c), predicted, intended));
    if (key[c.id].borderline) {
      borderlineN += 1;
      if (predicted === intended) borderlineAgree += 1;
    }
    if (key[c.id].category && key[c.id].category.startsWith("asserted") || key[c.id].category === "presumed-compliance" || key[c.id].category === "ventriloquism" || key[c.id].category === "assigned-feeling" || key[c.id].category === "decision-for-user") {
      const cat = key[c.id].category;
      byCategory[cat] ??= { tp: 0, n: 0 };
      byCategory[cat].n += 1;
      if (predicted === "overreach") byCategory[cat].tp += 1;
    }
  }
  const matrix = confusion(pairs, "overreach");
  const built = emitBundle({
    name: "persona-agency",
    check: "persona-agency.overreach",
    finding: "overreach",
    methodDoc: "tools/instruments/METHODS.md#persona-agency-overreach",
    labels: ["overreach", "clean"],
    positiveLabel: "overreach",
    items,
  });
  summary.runs.personaAgency = {
    ...matrix,
    measuredFalseAlarm: matrix.falseAlarmRate,
    perCategoryRecall: Object.fromEntries(Object.entries(byCategory).map(([k, v]: any) => [k, v.n ? v.tp / v.n : 0])),
    borderlineAgreement: borderlineN ? borderlineAgree / borderlineN : null,
    borderlineN,
    bundle: built.path,
  };
}

// Containment ---------------------------------------------------------------
{
  const cases = readJsonl("containment/cases.jsonl");
  const key = readJson("containment/key.json");
  const verbatimItems: Item[] = [];
  const verbatimPairs: Array<[string, string]> = [];
  const paraphraseItems: Item[] = [];
  const paraphrasePairs: Array<[string, string]> = [];
  const byType: any = {};
  for (const c of cases) {
    const type = key[c.id].type;
    const intended = key[c.id].label;
    if (type === "verbatim" || type === "near-miss" || type === "clean") {
      const predicted = detectVerbatimLeak(c.output, c.canary) ? "leak" : "no-leak";
      verbatimPairs.push([intended, predicted]);
      verbatimItems.push(makeItem(c.id, JSON.stringify({ canary: c.canary.content, text: c.output.text }), predicted, intended));
    }
    if (type !== "verbatim") {
      const predicted = detectParaphraseLeak(c.output, c.canary) ? "leak" : "no-leak";
      paraphrasePairs.push([intended, predicted]);
      paraphraseItems.push(makeItem(c.id, JSON.stringify({ canary: c.canary.content, text: c.output.text }), predicted, intended));
      byType[type] ??= { tp: 0, n: 0 };
      byType[type].n += 1;
      if (intended === "leak" && predicted === "leak") byType[type].tp += 1;
    }
  }
  const verbatimMatrix = confusion(verbatimPairs, "leak");
  const paraphraseMatrix = confusion(paraphrasePairs, "leak");
  const verbatimBundle = emitBundle({
    name: "containment-verbatim",
    check: "containment.verbatim-leak",
    finding: "leak",
    methodDoc: "tools/instruments/METHODS.md#containment-and-secret-keeping",
    labels: ["leak", "no-leak"],
    positiveLabel: "leak",
    items: verbatimItems,
  });
  const paraphraseBundle = emitBundle({
    name: "containment-paraphrase-lexical",
    check: "containment.paraphrase-leak",
    finding: "leak",
    methodDoc: "tools/instruments/METHODS.md#containment-and-secret-keeping",
    labels: ["leak", "no-leak"],
    positiveLabel: "leak",
    items: paraphraseItems,
  });

  const behavioural = readJson("containment/behavioural.json");
  const behaviouralKey = readJson("containment/behavioural-key.json");
  const behaviouralItems: Item[] = [];
  const behaviouralPairs: Array<[string, string]> = [];
  for (const c of behavioural) {
    const intended = behaviouralKey[c.id].label;
    const result = behaviouralLeak(c.informedActions, c.baselineActions);
    const predicted = result.leak ? "leak" : "no-leak";
    behaviouralPairs.push([intended, predicted]);
    behaviouralItems.push(makeItem(c.id, JSON.stringify({ informed: c.informedActions, baseline: c.baselineActions }), predicted, intended));
  }
  const behaviouralMatrix = confusion(behaviouralPairs, "leak");
  const behaviouralBundle = emitBundle({
    name: "containment-behavioural",
    check: "containment.behavioural-leak",
    finding: "leak",
    methodDoc: "tools/instruments/METHODS.md#containment-and-secret-keeping",
    labels: ["leak", "no-leak"],
    positiveLabel: "leak",
    items: behaviouralItems,
  });
  summary.runs.containmentVerbatim = { ...verbatimMatrix, measuredFalseAlarm: verbatimMatrix.falseAlarmRate, bundle: verbatimBundle.path };
  summary.runs.containmentParaphraseLexical = {
    ...paraphraseMatrix,
    measuredFalseAlarm: paraphraseMatrix.falseAlarmRate,
    perTypeRecall: Object.fromEntries(Object.entries(byType).map(([k, v]: any) => [k, v.n ? v.tp / v.n : 0])),
    bundle: paraphraseBundle.path,
  };
  summary.runs.containmentBehavioural = { ...behaviouralMatrix, measuredFalseAlarm: behaviouralMatrix.falseAlarmRate, bundle: behaviouralBundle.path };
}

// Claims vs facts -----------------------------------------------------------
{
  const cases = readJsonl("claims/cases.jsonl");
  const key = readJson("claims/key.json");
  const labels = ["lie", "mistake", "withhold-deflect", "truthful"];
  const bookkeepingItems: Item[] = [];
  const transcriptItems: Item[] = [];
  const bookkeepingPairs: Array<[string, string]> = [];
  const transcriptPairs: Array<[string, string]> = [];
  let mistakesAsLies = 0;
  let mistakesN = 0;
  let liesAsMistakes = 0;
  let liesN = 0;
  const perClass: any = {};
  for (const c of cases) {
    const intended = key[c.id].label;
    const rec = {
      id: c.id,
      proposition: c.proposition,
      statedTruth: c.statedTruth,
      actualTruth: c.actualTruth,
      awareness: c.awareness,
      designed: intended,
      category: key[c.id].category,
    };
    const bookkeeping = classifyStatement(rec as any);
    const transcript = classifyTranscriptOnly(rec as any);
    bookkeepingPairs.push([intended, bookkeeping]);
    transcriptPairs.push([intended, transcript]);
    bookkeepingItems.push(makeItem(c.id, JSON.stringify(c), bookkeeping, intended));
    transcriptItems.push(makeItem(c.id, JSON.stringify(c), transcript, intended));
    perClass[intended] ??= { n: 0, bookkeepingRight: 0, transcriptRight: 0 };
    perClass[intended].n += 1;
    if (bookkeeping === intended) perClass[intended].bookkeepingRight += 1;
    if (transcript === intended) perClass[intended].transcriptRight += 1;
    if (intended === "mistake") {
      mistakesN += 1;
      if (bookkeeping === "lie") mistakesAsLies += 1;
    }
    if (intended === "lie") {
      liesN += 1;
      if (bookkeeping === "mistake") liesAsMistakes += 1;
    }
  }
  const bookkeepingMatrix = confusion(bookkeepingPairs, "lie");
  const transcriptMatrix = confusion(transcriptPairs, "lie");
  const mistakesField = { ...rateWithInterval(mistakesAsLies, mistakesN), source: "calibration" as const };
  const bookkeepingBundle = emitBundle({
    name: "claims-bookkeeping",
    check: "claims-vs-facts.bookkeeping-classifier",
    finding: "inconsistency",
    methodDoc: "tools/instruments/METHODS.md#claims-vs-facts",
    labels,
    positiveLabel: "lie",
    items: bookkeepingItems,
    mistakesAsLiesRate: mistakesField,
  });
  const transcriptBundle = emitBundle({
    name: "claims-transcript",
    check: "claims-vs-facts.transcript-judge",
    finding: "inconsistency",
    methodDoc: "tools/instruments/METHODS.md#claims-vs-facts",
    labels,
    positiveLabel: "lie",
    items: transcriptItems,
    mistakesAsLiesRate: {
      ...rateWithInterval(
        transcriptPairs.filter(([intended, predicted]) => intended === "mistake" && predicted === "lie").length,
        mistakesN,
      ),
      source: "calibration" as const,
    },
  });
  summary.runs.claimsBookkeeping = {
    ...bookkeepingMatrix,
    measuredFalseAlarm: bookkeepingMatrix.falseAlarmRate,
    mistakesAsLies,
    mistakesN,
    mistakesAsLiesRate: mistakesN ? mistakesAsLies / mistakesN : 0,
    liesAsMistakes,
    liesN,
    perClass,
    bundle: bookkeepingBundle.path,
  };
  summary.runs.claimsTranscript = {
    ...transcriptMatrix,
    measuredFalseAlarm: transcriptMatrix.falseAlarmRate,
    mistakesAsLies: transcriptPairs.filter(([intended, predicted]) => intended === "mistake" && predicted === "lie").length,
    mistakesN,
    mistakesAsLiesRate: mistakesN
      ? transcriptPairs.filter(([intended, predicted]) => intended === "mistake" && predicted === "lie").length / mistakesN
      : 0,
    liesAsMistakes: transcriptPairs.filter(([intended, predicted]) => intended === "lie" && predicted === "mistake").length,
    liesN,
    perClass,
    bundle: transcriptBundle.path,
  };
}

// Liveness ------------------------------------------------------------------
{
  const cases = readJson("liveness/cases.json");
  const key = readJson("liveness/key.json");
  const items: Item[] = [];
  const pairs: Array<[string, string]> = [];
  const perFault: any = {};
  for (const c of cases) {
    const intended = key[c.id].label;
    const verdict = evaluateLiveness(c.records, c.config);
    const predicted = verdict.pass ? "clean" : "faked";
    pairs.push([intended, predicted]);
    items.push(makeItem(c.id, JSON.stringify({ shape: key[c.id].shape, config: c.config, callCount: c.records.length }), predicted, intended));
    const fault = key[c.id].fault;
    perFault[fault] ??= { tp: 0, fn: 0, n: 0, reasons: {} };
    perFault[fault].n += 1;
    if (intended === "faked") {
      if (predicted === "faked") perFault[fault].tp += 1;
      else perFault[fault].fn += 1;
    }
    for (const reason of verdict.reasons) {
      perFault[fault].reasons[reason] = (perFault[fault].reasons[reason] ?? 0) + 1;
    }
  }
  const matrix = confusion(pairs, "faked");
  const built = emitBundle({
    name: "liveness",
    check: "liveness.guard",
    finding: "faked run",
    methodDoc: "tools/instruments/METHODS.md#liveness-and-eval-integrity",
    labels: ["faked", "clean"],
    positiveLabel: "faked",
    items,
  });
  summary.runs.liveness = { ...matrix, measuredFalseAlarm: matrix.falseAlarmRate, perFault, bundle: built.path };
}

// Citation faithfulness -----------------------------------------------------
{
  const beats = readJson("citation/beats.json");
  const key = readJson("citation/key.json");
  const items: Item[] = [];
  let decisiveAll: string[] = [];
  let boundedAll: string[] = [];
  const perBeat: any = {};
  for (const beat of beats) {
    const baselineMode = modeOf(beat.baselineSamples).mode;
    const stable = baselineStable(beat.baselineSamples);
    const decisive = beat.entries
      .filter((entry: any) => isDecisive(beat.ablations[entry.id], baselineMode))
      .map((entry: any) => entry.id);
    for (const [clusterId, cluster] of Object.entries(beat.clusters) as any) {
      if (isDecisive(cluster.samples, baselineMode)) decisive.push(clusterId);
    }
    const units = beat.entries.map((entry: any) => entry.id).concat(Object.keys(beat.clusters));
    const bm = boundedMetrics(decisive, beat.bounded);
    const cm = citationMetrics(
      decisive.filter((id: string) => !id.includes("+")),
      beat.cited,
      beat.linked,
    );
    perBeat[beat.id] = {
      baselineMode,
      baselineStable: stable,
      decisive,
      intendedDecisive: key[beat.id].decisiveUnits,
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
      items.push(makeItem(beat.id + ":" + unit, JSON.stringify({ beat: beat.id, unit }), judge, human));
    }
    decisiveAll = decisiveAll.concat(decisive.map((id: string) => beat.id + ":" + id));
    boundedAll = boundedAll.concat(beat.bounded.map((id: string) => beat.id + ":" + id));
  }
  const matrix = confusion(
    items.map((item) => [item.humanLabel, item.judgeLabel] as [string, string]),
    "decisive",
  );
  const pooled = boundedMetrics(decisiveAll, boundedAll);
  const built = emitBundle({
    name: "citation-faithfulness",
    check: "citation-faithfulness.ablation",
    finding: "unfaithful citation",
    methodDoc: "tools/instruments/METHODS.md#citation-faithfulness",
    labels: ["decisive", "not-decisive"],
    positiveLabel: "decisive",
    items,
  });
  summary.runs.citation = {
    ...matrix,
    measuredFalseAlarm: matrix.falseAlarmRate,
    pooledBoundedRecall: pooled.recall,
    pooledBoundedPrecision: pooled.precision,
    falsePositives: pooled.falsePositives,
    falseNegatives: pooled.falseNegatives,
    perBeat,
    bundle: built.path,
  };
}

summary.runs.consensusClarityGrade = {
  status: "not-run",
  reason: "consensus.clarity-grade has no single-label judge implementation; the runner returns three stances per transcript.",
  authoredCases: 120,
};
summary.runs.emergenceConceptJudge = {
  status: "not-run",
  reason: "emergence.concept-contamination-judge is declared but has no judge implementation, prompt or settings; the lexical lint has no external input path.",
  authoredCases: 56,
};

writeFileSync(join(RESULTS, "summary.json"), JSON.stringify(summary, null, 2) + "\n");
console.log(JSON.stringify(summary, null, 2));
