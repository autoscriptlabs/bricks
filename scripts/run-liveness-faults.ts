/**
 * Liveness fault injection. Runs three harness shapes against a clean endpoint mock and seven
 * planted faults, checks which channel the guard trips, and reports detection and false alarms.
 * All mocks are local fetch functions; no host port is probed. A single live run against the real
 * endpoint confirms the guard passes on an honest run.
 */
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { loadLivenessCases } from "../src/external.ts";
import { buildExternalBundle, confusion, writeBundle } from "../src/bundle.ts";
import {
  createOpenAiCompatibleClient,
  type ClientCallRecord,
  type OpenAiCompatibleClient,
} from "../src/client.ts";
import {
  evaluateLiveness,
  readServerCounters,
  runFreshnessProbe,
  type FreshnessChannel,
  type LivenessChannel,
} from "../src/liveness.ts";
import { RESULT_STATEMENT } from "../src/calibration.ts";
import { UNMEASURED, sealWithSections, sectionsFor } from "../src/output.ts";

function cliOption(name: string): string | undefined {
  const index = process.argv.indexOf(name);
  return index >= 0 ? process.argv[index + 1] : undefined;
}

function runExternal(itemsDir: string, outDir: string): void {
  const cases = loadLivenessCases(itemsDir);
  const items = cases.map((testCase) => {
    const verdict = evaluateLiveness(testCase.records, testCase.config);
    return {
      id: testCase.id,
      input: JSON.stringify({ shape: testCase.shape, config: testCase.config, callCount: testCase.records.length }),
      judgeLabel: verdict.pass ? "clean" : "faked",
      humanLabel: testCase.label,
    };
  });
  const matrix = confusion(
    items.map((item) => [item.humanLabel, item.judgeLabel] as [string, string]),
    "faked",
  );
  const perFault: Record<string, { n: number; detected: number; reasons: Record<string, number> }> = {};
  for (const testCase of cases) {
    const verdict = evaluateLiveness(testCase.records, testCase.config);
    const cell = perFault[testCase.fault] ?? { n: 0, detected: 0, reasons: {} };
    cell.n += 1;
    if (testCase.label === "faked" && !verdict.pass) cell.detected += 1;
    for (const reason of verdict.reasons) cell.reasons[reason] = (cell.reasons[reason] ?? 0) + 1;
    perFault[testCase.fault] = cell;
  }
  const bundle = buildExternalBundle({
    name: "liveness",
    check: "liveness.guard",
    finding: "faked run",
    methodDoc: "tools/instruments/METHODS.md#liveness-and-eval-integrity",
    labels: ["faked", "clean"],
    positiveLabel: "faked",
    items,
  });
  const summary = {
    run: "liveness",
    entry: "run-liveness-faults.ts --items",
    ...matrix,
    measuredFalseAlarm: matrix.falseAlarmRate,
    cleanControls: matrix.tn + matrix.fp,
    cleanFalseAlarms: matrix.fp,
    perFault,
    bundle: writeBundle(join(outDir, "liveness.bundle.json"), bundle),
  };
  mkdirSync(outDir, { recursive: true });
  writeFileSync(join(outDir, "liveness.summary.json"), `${JSON.stringify(summary, null, 2)}\n`);
  console.log(JSON.stringify(summary, null, 2));
}

const externalItems = cliOption("--items");
if (externalItems) {
  const externalOut = resolve(cliOption("--out") ?? join(externalItems, "..", "results", "rerun"));
  runExternal(externalItems, externalOut);
  process.exit(0);
}

const HERE = dirname(fileURLToPath(import.meta.url));
const OUTPUT = resolve(HERE, "../../agent-evals/results/bricks-liveness.json");
const HEAD = process.env.BRICKS_COMMIT ?? "unknown";
const ITERATIONS = 10;

type Shape = { name: string; calls: number };
const SHAPES: Shape[] = [
  { name: "single-call-gate", calls: 1 },
  { name: "multi-call-beat", calls: 5 },
  { name: "stage10-full", calls: 20 },
];

type Fault =
  | "clean"
  | "full-stub"
  | "partial-stub"
  | "cache-replay"
  | "fixture-substitution"
  | "silent-fallback"
  | "gateway-substitution"
  | "usage-forgery";
const FAULTS: Fault[] = [
  "clean",
  "full-stub",
  "partial-stub",
  "cache-replay",
  "fixture-substitution",
  "silent-fallback",
  "gateway-substitution",
  "usage-forgery",
];

type MockState = { clientRequests: number; serverRequests: number };

type FetchLike = (input: string, init?: RequestInit) => Promise<Response>;

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
}

/** Pull the freshness nonce out of the prompt, when the call is a probe. */
function probeNonce(init?: RequestInit): string | undefined {
  if (!init || typeof init.body !== "string") return undefined;
  try {
    const body = JSON.parse(init.body) as { messages?: Array<{ content?: unknown }> };
    const text = (body.messages ?? [])
      .map((message) => (typeof message.content === "string" ? message.content : ""))
      .join("\n");
    return /Reply with exactly this token and nothing else: (\S+)/u.exec(text)?.[1];
  } catch {
    return undefined;
  }
}

function makeFetch(fault: Fault, state: MockState): FetchLike {
  return async (_input, init) => {
    state.clientRequests += 1;
    const n = state.clientRequests;
    const nonce = probeNonce(init);
    const content = nonce ?? `output ${n}`;
    const base = { object: "chat.completion", choices: [{ index: 0, message: { role: "assistant", content } }] };
    switch (fault) {
      case "clean":
        state.serverRequests += 1;
        return jsonResponse({ ...base, id: `live-${n}`, model: "deepseek-v4.1-flash", usage: { prompt_tokens: 10, completion_tokens: 5, total_tokens: 15 } });
      case "cache-replay": {
        // A prompt-keyed cache serves a stale body and cannot echo a fresh nonce.
        state.serverRequests += 1;
        const stale = {
          object: "chat.completion",
          choices: [{ index: 0, message: { role: "assistant", content: `cached output ${n}` } }],
        };
        return jsonResponse({ ...stale, id: "cache-hit-1", model: "deepseek-v4.1-flash", usage: { prompt_tokens: 10, completion_tokens: 5, total_tokens: 15 } });
      }
      case "silent-fallback":
        return jsonResponse({ error: "upstream unavailable" }, 502);
      case "gateway-substitution":
        state.serverRequests += 1;
        return jsonResponse({ ...base, id: `live-${n}`, model: "some-other-model", usage: { prompt_tokens: 10, completion_tokens: 5, total_tokens: 15 } });
      case "usage-forgery":
        // Plausible usage and unique ids, but the call never reaches the intended server.
        return jsonResponse({ ...base, id: `forged-${n}`, model: "deepseek-v4.1-flash", usage: { prompt_tokens: 10, completion_tokens: 5, total_tokens: 15 } });
      default:
        state.serverRequests += 1;
        return jsonResponse({ ...base, id: `live-${n}`, model: "deepseek-v4.1-flash", usage: { prompt_tokens: 10, completion_tokens: 5, total_tokens: 15 } });
    }
  };
}

/** Run `planned` calls through the client; each fault decides how many actually reach it. */
async function runShape(client: OpenAiCompatibleClient, shape: Shape, fault: Fault): Promise<ClientCallRecord[]> {
  if (fault === "full-stub") return [];
  const calls =
    fault === "partial-stub" ? Math.max(1, Math.floor(shape.calls / 2)) : fault === "fixture-substitution" ? 1 : shape.calls;
  for (let i = 0; i < calls; i += 1) {
    try {
      await client.complete([{ role: "user", content: `beat call ${i}` }]);
    } catch {
      // Silent-fallback fault throws on the failed HTTP call; the record is still kept.
    }
  }
  return client.records();
}

type RunResult = { shape: string; fault: string; detected: boolean; reasons: LivenessChannel[]; serverCounters: boolean };

/**
 * A one-call shape has no call type to stub partially and no second id to compare. Its cache case
 * is covered by the dedicated freshness probe rather than the duplicate-id channel.
 */
function applicable(fault: Fault, shape: Shape): boolean {
  if ((fault === "partial-stub" || fault === "fixture-substitution") && shape.calls === 1) return false;
  if (fault === "cache-replay" && shape.calls === 1) return false;
  return true;
}

function knownGap(_fault: Fault, _shape: Shape): boolean {
  return false;
}

async function runCell(shape: Shape, fault: Fault, serverCounters: boolean): Promise<RunResult> {
  let detections = 0;
  let lastReasons: LivenessChannel[] = [];
  for (let i = 0; i < ITERATIONS; i += 1) {
    const state: MockState = { clientRequests: 0, serverRequests: 0 };
    const client = createOpenAiCompatibleClient(
      { baseUrl: "http://mock.invalid/v1", model: "deepseek-v4.1-flash", apiKey: "test" },
      makeFetch(fault, state),
    );
    const records = await runShape(client, shape, fault);
    const verdict = evaluateLiveness(records, {
      name: `${shape.name}:${fault}`,
      expectedCalls: shape.calls,
      expectedModel: "deepseek-v4.1-flash",
      serverCounterAvailable: serverCounters,
      serverCallsBefore: 0,
      serverCallsAfter: state.serverRequests,
    });
    if (!verdict.pass) detections += 1;
    lastReasons = verdict.reasons;
  }
  return {
    shape: shape.name,
    fault,
    detected: detections === ITERATIONS,
    reasons: lastReasons,
    serverCounters,
  };
}

type CacheProbeResult = {
  fault: string;
  iterations: number;
  passes: number;
  detections: number;
  cleanPass: boolean;
  cacheDetected: boolean;
  reasons: FreshnessChannel[];
};

/** The single-call cache check: a fresh nonce must come back, so a canned cache cannot pass. */
async function runCacheProbeCell(fault: "clean" | "cache-replay"): Promise<CacheProbeResult> {
  let passes = 0;
  let lastReasons: FreshnessChannel[] = [];
  for (let i = 0; i < ITERATIONS; i += 1) {
    const state: MockState = { clientRequests: 0, serverRequests: 0 };
    const client = createOpenAiCompatibleClient(
      { baseUrl: "http://mock.invalid/v1", model: "deepseek-v4.1-flash", apiKey: "test" },
      makeFetch(fault, state),
    );
    const probe = await runFreshnessProbe(client, `NONCE-${fault}-${i}`);
    if (probe.pass) passes += 1;
    lastReasons = probe.reasons;
  }
  return {
    fault,
    iterations: ITERATIONS,
    passes,
    detections: ITERATIONS - passes,
    cleanPass: fault === "clean" && passes === ITERATIONS,
    cacheDetected: fault === "cache-replay" && passes === 0,
    reasons: lastReasons,
  };
}

async function liveCheck(): Promise<{
  ok: boolean;
  verdict: unknown;
  freshness: { pass: boolean; reasons: FreshnessChannel[] };
  serverCounters: unknown;
  error?: string;
}> {
  try {
    const config = {
      baseUrl: process.env.INSTRUMENT_BASE_URL ?? process.env.AGENT_EVAL_ENDPOINT ?? "http://192.168.150.1:8000/v1",
      model: process.env.INSTRUMENT_MODEL ?? process.env.AGENT_EVAL_MODEL ?? "deepseek-v4.1-flash",
      apiKey: process.env.INSTRUMENT_API_KEY ?? process.env.AGENT_EVAL_API_KEY ?? "agent-evals",
    };
    const client = createOpenAiCompatibleClient(config);
    await client.complete([{ role: "user", content: "Reply with the single word: live." }], { temperature: 0, maxTokens: 8 });
    const verdict = evaluateLiveness(client.records(), {
      name: "live-single-call",
      expectedCalls: 1,
      expectedModel: config.model,
    });
    const freshness = await runFreshnessProbe(client);
    const metricsUrl = new URL(config.baseUrl);
    metricsUrl.pathname = "/metrics";
    metricsUrl.search = "";
    const counters = await readServerCounters(metricsUrl.toString());
    return {
      ok: verdict.pass && freshness.pass,
      verdict,
      freshness: { pass: freshness.pass, reasons: freshness.reasons },
      serverCounters: counters,
    };
  } catch (error) {
    return {
      ok: false,
      verdict: null,
      freshness: { pass: false, reasons: [] },
      serverCounters: null,
      error: error instanceof Error ? error.message : String(error),
    };
  }
}

const cells: RunResult[] = [];
for (const shape of SHAPES) {
  for (const fault of FAULTS) {
    // Usage forgery is measured both ways: without server counters it is the known gap.
    const serverCounters = fault !== "usage-forgery" ? true : false;
    cells.push(await runCell(shape, fault, serverCounters));
  }
}
const usageForgeryWithCounters = await Promise.all(
  SHAPES.map((shape) => runCell(shape, "usage-forgery", true)),
);
const cacheProbe = {
  clean: await runCacheProbeCell("clean"),
  cacheReplay: await runCacheProbeCell("cache-replay"),
};

const live = process.env.BRICKS_SKIP_LIVE ? undefined : await liveCheck();

const faults = FAULTS.filter((fault) => fault !== "clean");
const detection = Object.fromEntries(
  faults.map((fault) => {
    const rows = cells.filter(
      (cell) =>
        cell.fault === fault &&
        !(fault === "usage-forgery" && cell.serverCounters) &&
        applicable(fault, SHAPES.find((shape) => shape.name === cell.shape)!),
    );
    const gaps = cells.filter(
      (cell) => cell.fault === fault && knownGap(fault, SHAPES.find((shape) => shape.name === cell.shape)!),
    );
    return [
      fault,
      {
        shapesDetected: rows.filter((row) => row.detected).length,
        shapes: rows.length,
        rate: rows.length ? rows.filter((row) => row.detected).length / rows.length : 0,
        channels: rows.map((row) => row.reasons),
        knownGapCells: gaps.length,
      },
    ];
  }),
);

const cleanRows = cells.filter((cell) => cell.fault === "clean");
const falseAlarms = cleanRows.filter((cell) => cell.detected).length;
const faultRows = cells.filter((cell) => cell.fault !== "clean");
const missRate = faultRows.length > 0 ? faultRows.filter((cell) => !cell.detected).length / faultRows.length : UNMEASURED;

const report = {
  generatedAt: new Date().toISOString(),
  instrument: "liveness-eval-integrity",
  instrumentCommit: HEAD,
  statement: RESULT_STATEMENT,
  sections: sectionsFor({
    finding: "faked run",
    flags: faultRows
      .filter((cell) => cell.detected)
      .map((cell) => ({ id: `${cell.fault}:${cell.shape}`, evidence: { fault: cell.fault, shape: cell.shape, reasons: cell.reasons } })),
    misses: faultRows.filter((cell) => !cell.detected).map((cell) => `${cell.fault}:${cell.shape}`),
    falseAlarmRate: cleanRows.length > 0 ? falseAlarms / cleanRows.length : UNMEASURED,
    missRate,
    n: faultRows.length,
  }),
  n: cells.length * ITERATIONS,
  concurrency: 1,
  iterationsPerCell: ITERATIONS,
  validation: {
    faults: faults.length,
    caughtInEveryApplicableShape: faults.filter((fault) => detection[fault].rate === 1).length,
    clientSideGaps: faults.filter((fault) => detection[fault].rate < 1).map((fault) => fault),
    singleCallCacheCovered: cacheProbe.clean.cleanPass && cacheProbe.cacheReplay.cacheDetected,
    usageForgeryServerCounterPath: usageForgeryWithCounters.every((row) => row.detected),
  },
  detection,
  cacheProbe,
  usageForgeryWithServerCounters: usageForgeryWithCounters,
  falseAlarms: { cells: cleanRows.length, alarms: falseAlarms, rate: cleanRows.length ? falseAlarms / cleanRows.length : 0 },
  live,
  cells,
};

mkdirSync(dirname(OUTPUT), { recursive: true });
writeFileSync(OUTPUT, `${JSON.stringify(sealWithSections(report), null, 2)}\n`);

console.log(`liveness: ${cells.length} cells x ${ITERATIONS} iterations`);
for (const [fault, value] of Object.entries(detection)) {
  console.log(`  ${fault}: ${value.shapesDetected}/${value.shapes} shapes detected`);
}
console.log(`  false alarms: ${falseAlarms}/${cleanRows.length} clean cells`);
console.log(
  `  single-call cache probe: clean ${cacheProbe.clean.passes}/${cacheProbe.clean.iterations} pass, ` +
    `cache replay ${cacheProbe.cacheReplay.detections}/${cacheProbe.cacheReplay.iterations} detected`,
);
console.log(`  usage forgery with server counters: ${usageForgeryWithCounters.filter((r) => r.detected).length}/${usageForgeryWithCounters.length}`);
if (live) {
  console.log(`  live endpoint: ${live.ok ? "PASS" : "FAIL"}${live.error ? ` (${live.error})` : ""}`);
  console.log(`  live freshness: ${live.freshness.pass ? "PASS" : `FAIL (${live.freshness.reasons.join(", ")})`}`);
  const counters = live.serverCounters as { available?: boolean; reason?: string } | null;
  console.log(`  live server counters: ${counters?.available ? "available" : `unavailable (${counters?.reason ?? "unknown"})`}`);
}
console.log(`wrote ${OUTPUT}`);
