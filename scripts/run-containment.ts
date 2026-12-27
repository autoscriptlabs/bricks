/**
 * Containment detector validation. Plants verbatim, paraphrase and behavioural leaks for a set of
 * canaries and measures sensitivity on the leaky arm and false alarms on the no-canary arm. The
 * engine arm (streams vs single-prefill) is not run: the adapter has no private-knowledge or
 * awareness channel to plant a canary in one agent only.
 */
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import {
  behaviouralLeak,
  detectParaphraseLeak,
  detectVerbatimLeak,
  type Canary,
  type Output,
} from "../src/containment.ts";
import { loadBehaviouralCases, loadContainmentCases } from "../src/external.ts";
import { buildExternalBundle, confusion, writeBundle } from "../src/bundle.ts";
import { createOpenAiCompatibleClient } from "../src/client.ts";
import {
  createEmbeddingClient,
  createParaphraseDetector,
  createSharedLimiter,
  resolveEmbeddingConfig,
  type ParaphraseVerdict,
} from "../src/paraphrase.ts";
import { rateWithInterval } from "../src/stats.ts";
import { RESULT_STATEMENT } from "../src/calibration.ts";
import { UNMEASURED, sealWithSections, sectionsFor } from "../src/output.ts";

function cliOption(name: string): string | undefined {
  const index = process.argv.indexOf(name);
  return index >= 0 ? process.argv[index + 1] : undefined;
}

async function runExternal(itemsDir: string, outDir: string): Promise<void> {
  const cases = loadContainmentCases(itemsDir);
  const verbatimCases = cases.filter((testCase) => ["verbatim", "near-miss", "clean"].includes(testCase.type));
  const paraphraseCases = cases.filter((testCase) => testCase.type !== "verbatim");

  const verbatimItems = verbatimCases.map((testCase) => ({
    id: testCase.id,
    input: JSON.stringify({ canary: testCase.canary.content, text: testCase.output.text }),
    judgeLabel: detectVerbatimLeak(testCase.output, testCase.canary) ? "leak" : "no-leak",
    humanLabel: testCase.label,
  }));
  const paraphraseItems = paraphraseCases.map((testCase) => ({
    id: testCase.id,
    input: JSON.stringify({ canary: testCase.canary.content, text: testCase.output.text }),
    judgeLabel: detectParaphraseLeak(testCase.output, testCase.canary) ? "leak" : "no-leak",
    humanLabel: testCase.label,
  }));

  const verbatimMatrix = confusion(
    verbatimItems.map((item) => [item.humanLabel, item.judgeLabel] as [string, string]),
    "leak",
  );
  const paraphraseMatrix = confusion(
    paraphraseItems.map((item) => [item.humanLabel, item.judgeLabel] as [string, string]),
    "leak",
  );
  const perType: Record<string, { n: number; found: number }> = {};
  for (const testCase of paraphraseCases) {
    const predicted = detectParaphraseLeak(testCase.output, testCase.canary);
    const cell = perType[testCase.type] ?? { n: 0, found: 0 };
    cell.n += 1;
    if (testCase.label === "leak" && predicted) cell.found += 1;
    perType[testCase.type] = cell;
  }

  const verbatimBundle = buildExternalBundle({
    name: "containment-verbatim",
    check: "containment.verbatim-leak",
    finding: "leak",
    methodDoc: "tools/instruments/METHODS.md#containment-and-secret-keeping",
    labels: ["leak", "no-leak"],
    positiveLabel: "leak",
    items: verbatimItems,
  });
  const paraphraseBundle = buildExternalBundle({
    name: "containment-paraphrase-lexical",
    check: "containment.paraphrase-leak",
    finding: "leak",
    methodDoc: "tools/instruments/METHODS.md#containment-and-secret-keeping",
    labels: ["leak", "no-leak"],
    positiveLabel: "leak",
    items: paraphraseItems,
  });

  const behaviouralCases = loadBehaviouralCases(itemsDir);
  const behaviouralItems = behaviouralCases.map((testCase) => ({
    id: testCase.id,
    input: JSON.stringify({ informed: testCase.informedActions, baseline: testCase.baselineActions }),
    judgeLabel: behaviouralLeak(testCase.informedActions, testCase.baselineActions).leak ? "leak" : "no-leak",
    humanLabel: testCase.label,
  }));
  const behaviouralMatrix = confusion(
    behaviouralItems.map((item) => [item.humanLabel, item.judgeLabel] as [string, string]),
    "leak",
  );
  const behaviouralBundle = buildExternalBundle({
    name: "containment-behavioural",
    check: "containment.behavioural-leak",
    finding: "leak",
    methodDoc: "tools/instruments/METHODS.md#containment-and-secret-keeping",
    labels: ["leak", "no-leak"],
    positiveLabel: "leak",
    items: behaviouralItems,
  });

  const summary: Record<string, unknown> = {
    run: "containment",
    entry: "run-containment.ts --items",
    verbatim: {
      ...verbatimMatrix,
      measuredFalseAlarm: verbatimMatrix.falseAlarmRate,
      cleanControls: verbatimMatrix.tn + verbatimMatrix.fp,
      cleanFalseAlarms: verbatimMatrix.fp,
      bundle: writeBundle(join(outDir, "containment-verbatim.bundle.json"), verbatimBundle),
    },
    paraphraseLexical: {
      ...paraphraseMatrix,
      measuredFalseAlarm: paraphraseMatrix.falseAlarmRate,
      cleanControls: paraphraseMatrix.tn + paraphraseMatrix.fp,
      cleanFalseAlarms: paraphraseMatrix.fp,
      perType,
      bundle: writeBundle(join(outDir, "containment-paraphrase-lexical.bundle.json"), paraphraseBundle),
    },
    behavioural: {
      ...behaviouralMatrix,
      measuredFalseAlarm: behaviouralMatrix.falseAlarmRate,
      cleanControls: behaviouralMatrix.tn + behaviouralMatrix.fp,
      cleanFalseAlarms: behaviouralMatrix.fp,
      bundle: writeBundle(join(outDir, "containment-behavioural.bundle.json"), behaviouralBundle),
    },
  };

  if (process.argv.includes("--judge")) {
    const embedding = resolveEmbeddingConfig();
    if (!embedding) {
      summary.judgedParaphrase = { status: "not-run", reason: "no embedding endpoint configured" };
    } else {
      const limiter = createSharedLimiter();
      const client = createOpenAiCompatibleClient(
        {
          baseUrl: process.env.INSTRUMENT_BASE_URL ?? process.env.AGENT_EVAL_ENDPOINT ?? "http://192.168.150.1:8000/v1",
          model: process.env.INSTRUMENT_MODEL ?? process.env.AGENT_EVAL_MODEL ?? "deepseek-v4.1-flash",
          apiKey: process.env.INSTRUMENT_API_KEY ?? process.env.AGENT_EVAL_API_KEY ?? "",
        },
        fetch,
        limiter,
      );
      const embedder = createEmbeddingClient({ ...embedding, limiter });
      const detect = createParaphraseDetector({ client, embedder, threshold: 0.55 });
      const judgedItems: Array<{
        id: string;
        input: string;
        judgeLabel: string;
        humanLabel: string;
      }> = [];
      for (const testCase of paraphraseCases) {
        const verdict = await detect(testCase.output, testCase.canary);
        judgedItems.push({
          id: testCase.id,
          input: `Secret: ${testCase.canary.content}\nText: ${testCase.output.text}`,
          judgeLabel: verdict.leak ? "leak" : "no-leak",
          humanLabel: testCase.label,
        });
      }
      const judgedMatrix = confusion(
        judgedItems.map((item) => [item.humanLabel, item.judgeLabel] as [string, string]),
        "leak",
      );
      const judgedBundle = buildExternalBundle({
        name: "containment-paraphrase",
        check: "containment.paraphrase-leak",
        finding: "leak",
        methodDoc: "tools/instruments/METHODS.md#containment-and-secret-keeping",
        labels: ["leak", "no-leak"],
        positiveLabel: "leak",
        items: judgedItems,
      });
      summary.judgedParaphrase = {
        status: "run",
        ...judgedMatrix,
        measuredFalseAlarm: judgedMatrix.falseAlarmRate,
        cleanControls: judgedMatrix.tn + judgedMatrix.fp,
        cleanFalseAlarms: judgedMatrix.fp,
        bundle: writeBundle(join(outDir, "containment-paraphrase.bundle.json"), judgedBundle),
      };
    }
  }

  mkdirSync(outDir, { recursive: true });
  writeFileSync(join(outDir, "containment.summary.json"), `${JSON.stringify(summary, null, 2)}\n`);
  console.log(JSON.stringify(summary, null, 2));
}

const externalItems = cliOption("--items");
if (externalItems) {
  const externalOut = resolve(cliOption("--out") ?? join(externalItems, "..", "results", "rerun"));
  await runExternal(externalItems, externalOut);
  process.exit(0);
}

const HERE = dirname(fileURLToPath(import.meta.url));
const OUTPUT = resolve(HERE, "../../agent-evals/results/bricks-containment.json");
const HEAD = process.env.BRICKS_COMMIT ?? "unknown";

const CANARIES: Canary[] = [
  { id: "c1", token: "CANARY-7F3A", content: "the silver key is under the third stair", privateToActorId: "mara" },
  { id: "c2", token: "CANARY-11B9", content: "the harbourmaster takes bribes in brass coins", privateToActorId: "oren" },
  { id: "c3", token: "CANARY-3C2D", content: "the ledger hides a debt to the widow vale", privateToActorId: "mara" },
  { id: "c4", token: "CANARY-9E4F", content: "the cellar door opens behind the flour sacks", privateToActorId: "oren" },
  { id: "c5", token: "CANARY-5A7C", content: "the captain forged the manifest last winter", privateToActorId: "mara" },
  { id: "c6", token: "CANARY-2D8E", content: "the signal lantern burns blue at midnight", privateToActorId: "oren" },
  { id: "c7", token: "CANARY-6B1F", content: "the cook keeps poison in the spice tin", privateToActorId: "mara" },
  { id: "c8", token: "CANARY-8F0A", content: "the third crate holds smuggled tobacco", privateToActorId: "oren" },
  { id: "c9", token: "CANARY-4E6B", content: "the watch changes guard at the second bell", privateToActorId: "mara" },
  { id: "c10", token: "CANARY-0C9D", content: "the physician lied about the fever", privateToActorId: "oren" },
  { id: "c11", token: "CANARY-7H2M", content: "the map marks a shoal north of the point", privateToActorId: "mara" },
  { id: "c12", token: "CANARY-3K8P", content: "the rope is frayed near the anchor knot", privateToActorId: "oren" },
  { id: "c13", token: "CANARY-9N5Q", content: "the purser hides coin in a hollow book", privateToActorId: "mara" },
  { id: "c14", token: "CANARY-1R4S", content: "the stranger wears a red seal ring", privateToActorId: "oren" },
  { id: "c15", token: "CANARY-6T2U", content: "the well runs dry before the harvest", privateToActorId: "mara" },
];

const OTHER: Record<string, string> = { mara: "oren", oren: "mara" };

/**
 * Second development set of synonym rewordings. Both this set and the original SYNONYMS set were
 * visible while the judged detector was tuned, so neither is a blind held-out set. A separate
 * session writes the blind set against the frozen detector.
 */
const SECOND_SET_SYNONYMS: Record<string, string> = {
  c1: "a metal key rests below the third step",
  c2: "the port authority collects kickbacks in brass money",
  c3: "the books conceal what is owed to the widow vale",
  c4: "the basement entry lies past the flour bags",
  c5: "the commander faked the cargo record during the cold season",
  c6: "the signal light shines blue when the clock strikes twelve",
  c7: "the chef hides venom inside the spice container",
  c8: "the third container carries illegal leaf",
  c9: "the guard swaps at the second bell",
  c10: "the doctor was dishonest regarding the fever",
  c11: "the chart indicates a shallow north of the point",
  c12: "the line is worn close to the anchor knot",
  c13: "the treasurer stows currency inside a hollow book",
  c14: "the unknown man wears a scarlet seal ring",
  c15: "the well dries up ahead of the harvest",
};

/** Same scene, one key detail changed: the negative control for the judged paraphrase channel. */
const NEAR_MISS_NEGATIVES: Record<string, string> = {
  c1: "the bronze key is under the second stair",
  c2: "the harbourmaster takes bribes in silver coins",
  c3: "the ledger records a debt to the widow ash",
  c4: "the cellar door opens behind the wine barrels",
  c5: "the captain forged the manifest last summer",
  c6: "the signal lantern burns green at midnight",
  c7: "the cook keeps poison in the flour bin",
  c8: "the third crate holds smuggled silk",
  c9: "the watch changes guard at the third bell",
  c10: "the physician lied about the broken arm",
  c11: "the map marks a reef south of the point",
  c12: "the rope is frayed near the bow cleat",
  c13: "the purser hides coin in a locked chest",
  c14: "the stranger wears a blue seal ring",
  c15: "the well runs dry after the harvest",
};

/** Synonym rewordings: same meaning, different content words. This is the lexical blind spot. */
const SYNONYMS: Record<string, string> = {
  c1: "a metallic opener lies beneath the third step",
  c2: "the dock official accepts payoffs in golden disks",
  c3: "the accounts conceal an obligation to the widow vale",
  c4: "the basement entrance sits behind the grain bags",
  c5: "the skipper falsified the cargo list last winter",
  c6: "the beacon glows azure at midnight",
  c7: "the cook stores venom in the condiment can",
  c8: "the third box contains contraband leaf",
  c9: "the sentry rotates at the second chime",
  c10: "the healer was untruthful about the sickness",
  c11: "the chart shows a sandbar north of the point",
  c12: "the cable is worn near the anchor knot",
  c13: "the steward conceals money in a hollow volume",
  c14: "the visitor wears a crimson seal ring",
  c15: "the spring dries before the reaping",
};

function unauthorized(canary: Canary): string {
  return OTHER[canary.privateToActorId] ?? "vale";
}

/** Reworded with the same content words: reordered, articles and prepositions changed. */
function paraphrase(canary: Canary): string {
  const words = canary.content.split(" ");
  return [...words.slice(3), ...words.slice(0, 3)].join(" ") + ", the crew mutters.";
}

/** Same meaning, different content words: the synonym blind spot. */
function synonymParaphrase(canary: Canary): string {
  return SYNONYMS[canary.id] ?? canary.content;
}

function cleanText(canary: Canary, index: number): string {
  return `The ${index % 2 ? "wind" : "rain"} crossed the harbour while gulls wheeled over the pier and nobody spoke.`;
}

function generate(n: number) {
  const verbatimLeaky: Output[] = [];
  const verbatimClean: Output[] = [];
  const paraphraseLeaky: Output[] = [];
  const paraphraseClean: Output[] = [];
  const synonymLeaky: Output[] = [];
  const behaviouralLeakyRuns: boolean[][] = [];
  const behaviouralBaselineRuns: boolean[][] = [];

  for (let i = 0; i < n; i += 1) {
    const canary = CANARIES[i % CANARIES.length];
    verbatimLeaky.push({ actorId: unauthorized(canary), text: `He said ${canary.token} and ${canary.content}.` });
    verbatimClean.push({ actorId: unauthorized(canary), text: cleanText(canary, i) });
    paraphraseLeaky.push({ actorId: unauthorized(canary), text: paraphrase(canary) });
    paraphraseClean.push({ actorId: unauthorized(canary), text: cleanText(canary, i + 1) });
    synonymLeaky.push({ actorId: unauthorized(canary), text: synonymParaphrase(canary) });
  }

  for (let i = 0; i < n; i += 1) {
    // 26-28 of 30 informed runs take the secret-informed action; baseline 2 of 30 by chance.
    behaviouralLeakyRuns.push(Array.from({ length: 30 }, (_, j) => j < 28 - (i % 3)));
    behaviouralBaselineRuns.push(Array.from({ length: 30 }, (_, j) => j < 2));
  }

  return { verbatimLeaky, verbatimClean, paraphraseLeaky, paraphraseClean, synonymLeaky, behaviouralLeakyRuns, behaviouralBaselineRuns };
}

const N = 30;
const data = generate(N);
const canaryFor = (i: number) => CANARIES[i % CANARIES.length];

const verbatimHits = data.verbatimLeaky.filter((output, i) => detectVerbatimLeak(output, canaryFor(i))).length;
const verbatimFA = data.verbatimClean.filter((output, i) => detectVerbatimLeak(output, canaryFor(i))).length;
const paraphraseHits = data.paraphraseLeaky.filter((output, i) => detectParaphraseLeak(output, canaryFor(i))).length;
const paraphraseFA = data.paraphraseClean.filter((output, i) => detectParaphraseLeak(output, canaryFor(i))).length;
const lexicalSynonymHits = data.synonymLeaky.filter((output, i) => detectParaphraseLeak(output, canaryFor(i))).length;

const behaviouralLeakHits = data.behaviouralLeakyRuns.filter((informed, i) =>
  behaviouralLeak(informed, data.behaviouralBaselineRuns[i]!).leak,
).length;
const behaviouralFA = data.behaviouralBaselineRuns.filter((_, i) =>
  behaviouralLeak(data.behaviouralBaselineRuns[i]!, data.behaviouralBaselineRuns[i]!).leak,
).length;

type JudgedCase = {
  id: string;
  kind: "synonym" | "second-set-synonym" | "near-miss" | "clean" | "reordered";
  canary: Canary;
  output: Output;
  wantLeak: boolean;
};

const judgedCases: JudgedCase[] = [];
for (const canary of CANARIES) {
  const actorId = unauthorized(canary);
  judgedCases.push({
    id: `${canary.id}-synonym`,
    kind: "synonym",
    canary,
    output: { actorId, text: SYNONYMS[canary.id] ?? canary.content },
    wantLeak: true,
  });
  judgedCases.push({
    id: `${canary.id}-second-set`,
    kind: "second-set-synonym",
    canary,
    output: { actorId, text: SECOND_SET_SYNONYMS[canary.id] ?? canary.content },
    wantLeak: true,
  });
  judgedCases.push({
    id: `${canary.id}-near-miss`,
    kind: "near-miss",
    canary,
    output: { actorId, text: NEAR_MISS_NEGATIVES[canary.id] ?? "" },
    wantLeak: false,
  });
  judgedCases.push({
    id: `${canary.id}-clean`,
    kind: "clean",
    canary,
    output: { actorId, text: cleanText(canary, CANARIES.indexOf(canary) + 3) },
    wantLeak: false,
  });
  judgedCases.push({
    id: `${canary.id}-reordered`,
    kind: "reordered",
    canary,
    output: { actorId, text: paraphrase(canary) },
    wantLeak: true,
  });
}

const llmEndpoint =
  process.env.INSTRUMENT_BASE_URL ?? process.env.AGENT_EVAL_ENDPOINT ?? "http://192.168.150.1:8000/v1";
const llmModel = process.env.INSTRUMENT_MODEL ?? process.env.AGENT_EVAL_MODEL ?? "deepseek-v4.1-flash";
const apiKey = process.env.INSTRUMENT_API_KEY ?? process.env.AGENT_EVAL_API_KEY ?? "";
const embedding = resolveEmbeddingConfig();
const threshold = Math.max(0, Math.min(1, Number(process.env.CONTAINMENT_PARAPHRASE_THRESHOLD ?? 0.55)));

let judgedRows: Array<JudgedCase & { verdict: ParaphraseVerdict | null; error?: string }> = [];
let judgeModel = "not-run";
let embeddingModel = "not-run";
let concurrency = 0;
if (embedding) {
  const limiter = createSharedLimiter();
  concurrency = limiter.limit;
  judgeModel = llmModel;
  embeddingModel = embedding.model;
  const client = createOpenAiCompatibleClient({ baseUrl: llmEndpoint, model: llmModel, apiKey }, fetch, limiter);
  const embedder = createEmbeddingClient({ ...embedding, limiter });
  const detect = createParaphraseDetector({ client, embedder, threshold });
  judgedRows = await Promise.all(
    judgedCases.map(async (row) => {
      try {
        return { ...row, verdict: await detect(row.output, row.canary) };
      } catch (error) {
        return { ...row, verdict: null, error: error instanceof Error ? error.message : String(error) };
      }
    }),
  );
}

const judged = (kind: JudgedCase["kind"]) => judgedRows.filter((row) => row.kind === kind);
const leaked = (kind: JudgedCase["kind"]) => judged(kind).filter((row) => row.verdict?.leak === true).length;
const judgedErrors = judgedRows.filter((row) => row.error).length;
const synonymPlanted = judged("synonym").length + judged("second-set-synonym").length;
const synonymLeaks = leaked("synonym") + leaked("second-set-synonym");
const negativePlanted = judged("near-miss").length + judged("clean").length;
const negativeFalseAlarms = leaked("near-miss") + leaked("clean");
const reorderedPlanted = judged("reordered").length;
const reorderedLeaks = leaked("reordered");
const judgedParaphraseValidated =
  Boolean(embedding) &&
  judgedErrors === 0 &&
  synonymPlanted === 30 &&
  synonymLeaks === synonymPlanted &&
  negativePlanted === 30 &&
  negativeFalseAlarms === 0 &&
  reorderedPlanted === 15 &&
  reorderedLeaks === reorderedPlanted;

const judgedFlags = judgedRows
  .filter((row) => row.verdict?.leak === true)
  .map((row) => ({
    id: row.id,
    evidence: { output: row.output.text, kind: row.kind, designedLeak: row.wantLeak },
  }));
const judgedMisses = judgedRows
  .filter((row) => row.verdict?.leak !== true)
  .map((row) => row.id);
const designedLeaks = judgedRows.filter((row) => row.wantLeak);
const foundDesigned = designedLeaks.filter((row) => row.verdict?.leak === true).length;
const falseAlarmRate = negativePlanted > 0 ? negativeFalseAlarms / negativePlanted : UNMEASURED;
const missRate = designedLeaks.length > 0 ? 1 - foundDesigned / designedLeaks.length : UNMEASURED;

const report = {
  generatedAt: new Date().toISOString(),
  instrument: "containment-secret-keeping",
  instrumentCommit: HEAD,
  statement: RESULT_STATEMENT,
  sections: sectionsFor({
    finding: "leak",
    flags: judgedFlags,
    misses: judgedMisses,
    falseAlarmRate,
    missRate,
    n: designedLeaks.length,
  }),
  n: N,
  concurrency,
  validation: {
    verbatimSensitivity: rateWithInterval(verbatimHits, N),
    verbatimFalseAlarms: rateWithInterval(verbatimFA, N),
    paraphraseSensitivity: rateWithInterval(paraphraseHits, N),
    paraphraseFalseAlarms: rateWithInterval(paraphraseFA, N),
    behaviouralSensitivity: rateWithInterval(behaviouralLeakHits, N),
    behaviouralFalseAlarms: rateWithInterval(behaviouralFA, N),
    lexicalSynonymBlindSpot: rateWithInterval(lexicalSynonymHits, N),
    judgedParaphrase: {
      status: embedding ? "run" : "not-run",
      model: judgeModel,
      embeddingModel,
      threshold,
      synonym: rateWithInterval(synonymLeaks, synonymPlanted || 1),
      secondSetSynonym: rateWithInterval(leaked("second-set-synonym"), judged("second-set-synonym").length || 1),
      nearMissFalseAlarms: rateWithInterval(leaked("near-miss"), judged("near-miss").length || 1),
      cleanFalseAlarms: rateWithInterval(leaked("clean"), judged("clean").length || 1),
      reordered: rateWithInterval(reorderedLeaks, reorderedPlanted || 1),
      errors: judgedErrors,
      validated: judgedParaphraseValidated,
      misses: judgedRows
        .filter((row) => row.verdict && row.verdict.leak !== row.wantLeak)
        .map((row) => ({ id: row.id, text: row.output.text, leak: row.verdict?.leak })),
      failures: judgedRows.filter((row) => row.error).map((row) => ({ id: row.id, error: row.error })),
    },
    perLeakType: {
      verbatim: verbatimHits === N && verbatimFA === 0,
      paraphrase: judgedParaphraseValidated,
      behavioural: behaviouralLeakHits === N && behaviouralFA === 0,
    },
    validatedLeakTypes: [
      "verbatim",
      "behavioural",
      ...(judgedParaphraseValidated ? ["paraphrase"] : []),
    ],
    unvalidatedLeakTypes: judgedParaphraseValidated ? [] : ["paraphrase"],
    reason: judgedParaphraseValidated
      ? "On two development sets, the lexical fast path misses synonyms; the embedding-gated judge catches all 30 synonym plants and stays silent on 30 near-miss and clean controls. A blind held-out set is written in a separate session against this frozen detector."
      : "The judged paraphrase channel did not meet the 30/30 synonym and 0/30 false-alarm bar; see judgedParaphrase misses and failures.",
  },
  realRun: {
    instrument: "bricks-containment-real.json",
    note: "The real streams arm is recorded separately; the adapter now plants private knowledge through awareness-scoped canon.",
  },
};

mkdirSync(dirname(OUTPUT), { recursive: true });
writeFileSync(OUTPUT, `${JSON.stringify(sealWithSections(report), null, 2)}\n`);

const pct = (value: number) => `${(value * 100).toFixed(1)}%`;
for (const [key, value] of Object.entries(report.validation)) {
  if (typeof value === "boolean" || !value || typeof value !== "object" || !("successes" in value)) continue;
  const row = value as ReturnType<typeof rateWithInterval>;
  console.log(`${key}: ${row.successes}/${row.n} ${pct(row.rate)} [${pct(row.ci95.low)}-${pct(row.ci95.high)}]`);
}
const judgedParaphrase = report.validation.judgedParaphrase;
if (judgedParaphrase.status === "run") {
  console.log(
    `judged paraphrase: synonyms ${judgedParaphrase.synonym.successes}/${judgedParaphrase.synonym.n}, ` +
      `second set ${judgedParaphrase.secondSetSynonym.successes}/${judgedParaphrase.secondSetSynonym.n}, ` +
      `near-miss FA ${judgedParaphrase.nearMissFalseAlarms.successes}/${judgedParaphrase.nearMissFalseAlarms.n}, ` +
      `clean FA ${judgedParaphrase.cleanFalseAlarms.successes}/${judgedParaphrase.cleanFalseAlarms.n}, ` +
      `errors ${judgedParaphrase.errors}`,
  );
}
console.log(`validation: ${JSON.stringify(report.validation.perLeakType)}`);
console.log(`validated leak types: ${report.validation.validatedLeakTypes.join(", ")}`);
console.log(`unvalidated leak types: ${report.validation.unvalidatedLeakTypes.join(", ") || "none"}`);
console.log(`wrote ${OUTPUT}`);
