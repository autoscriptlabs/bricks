/**
 * Liveness (evaluation-integrity) guard, reimplemented from
 * `instrument-liveness-eval-integrity.md` over the instrument client records.
 *
 * It is the boundary that stops a stubbed, cached, fixture-fed or silently-failed run from being
 * reported as live. Each channel below catches a different fault; usage forgery is invisible to
 * every client-side channel, so the guard only catches it when server-side counters are supplied.
 */
import { randomUUID } from "node:crypto";
import type { ClientCallRecord, OpenAiCompatibleClient } from "./client.ts";

export type LivenessGuardConfig = {
  name: string;
  /** Calls the harness shape must make. A short run is a stub, fixture or skipped call type. */
  expectedCalls: number;
  /** The model that should answer. A differing `responseModel` is gateway substitution. */
  expectedModel?: string;
  /** Require positive usage tokens on every endpoint call. Default true. */
  requireUsage?: boolean;
  /** Server-side request counter before and after the run, when the metrics endpoint is reachable. */
  serverCallsBefore?: number;
  serverCallsAfter?: number;
  serverCounterAvailable?: boolean;
};

export type LivenessChannel =
  | "missing-calls"
  | "failed-call"
  | "missing-usage"
  | "duplicate-or-missing-response-id"
  | "model-mismatch"
  | "server-counter-shortfall";

export type LivenessVerdict = {
  name: string;
  pass: boolean;
  reasons: LivenessChannel[];
  endpointCalls: number;
  expectedCalls: number;
  callsWithUsage: number;
  uniqueResponseIds: number;
  totalCalls: number;
  /** True when a forged endpoint is indistinguishable from a live one by these channels alone. */
  clientSideOnly: boolean;
};

function positiveUsage(record: ClientCallRecord): boolean {
  const usage = record.usage;
  if (!usage) return false;
  return (usage.totalTokens ?? 0) > 0 || ((usage.promptTokens ?? 0) > 0 && (usage.completionTokens ?? 0) > 0);
}

export function evaluateLiveness(
  records: readonly ClientCallRecord[],
  config: LivenessGuardConfig,
): LivenessVerdict {
  const requireUsage = config.requireUsage ?? true;
  const reasons = new Set<LivenessChannel>();

  const ok = records.filter((record) => record.ok);
  const endpointCalls = ok.length;

  if (endpointCalls < config.expectedCalls) reasons.add("missing-calls");
  if (records.some((record) => !record.ok)) reasons.add("failed-call");

  const withUsage = ok.filter(positiveUsage);
  if (requireUsage && withUsage.length < endpointCalls) reasons.add("missing-usage");

  const ids = ok.map((record) => record.responseId).filter((id): id is string => Boolean(id));
  const uniqueIds = new Set(ids);
  if (ids.length < endpointCalls || uniqueIds.size < ids.length) reasons.add("duplicate-or-missing-response-id");

  if (config.expectedModel) {
    const mismatch = ok.some(
      (record) => record.responseModel !== undefined && record.responseModel !== config.expectedModel,
    );
    if (mismatch) reasons.add("model-mismatch");
  }

  if (config.serverCounterAvailable) {
    const before = config.serverCallsBefore ?? 0;
    const after = config.serverCallsAfter ?? 0;
    if (after - before < config.expectedCalls) reasons.add("server-counter-shortfall");
  }

  return {
    name: config.name,
    pass: reasons.size === 0,
    reasons: [...reasons],
    endpointCalls,
    expectedCalls: config.expectedCalls,
    callsWithUsage: withUsage.length,
    uniqueResponseIds: uniqueIds.size,
    totalCalls: records.length,
    clientSideOnly: !config.serverCounterAvailable,
  };
}

export type ServerCounters = {
  available: boolean;
  requests?: number;
  tokens?: number;
  reason?: string;
};

/**
 * Parse vLLM's Prometheus counters. Summing across labels is intentional: the guard asks whether
 * the server saw at least the expected number of calls, not which model or route served them.
 */
export function parseServerCounters(text: string): { requests: number; tokens: number } {
  let requests = 0;
  let tokens = 0;
  for (const line of text.split(/\r?\n/u)) {
    if (!line || line.startsWith("#")) continue;
    const match = /^([A-Za-z0-9_:]+)(?:\{[^}]*\})?\s+([0-9.eE+-]+)/u.exec(line.trim());
    if (!match) continue;
    const name = match[1] ?? "";
    const value = Number(match[2]);
    if (!Number.isFinite(value)) continue;
    if (/^vllm:(?:request_success_total|request_total|num_requests_total|requests_total)$/u.test(name)) {
      requests += value;
    }
    if (/^vllm:(?:prompt_tokens_total|generation_tokens_total|tokens_total)$/u.test(name)) {
      tokens += value;
    }
  }
  return { requests, tokens };
}

/** Read the metrics endpoint. A 403 or a missing endpoint is a recorded unavailability, not a pass. */
export async function readServerCounters(
  url: string,
  fetchImpl: typeof fetch = fetch,
): Promise<ServerCounters> {
  try {
    const response = await fetchImpl(url, { headers: { accept: "text/plain" } });
    const text = await response.text();
    if (!response.ok) {
      return { available: false, reason: `HTTP ${response.status}: ${text.slice(0, 160)}` };
    }
    const parsed = parseServerCounters(text);
    return { available: true, requests: parsed.requests, tokens: parsed.tokens };
  } catch (error) {
    return { available: false, reason: error instanceof Error ? error.message : String(error) };
  }
}

export type FreshnessChannel = "missing-call" | "failed-call" | "missing-usage" | "missing-nonce";

export type FreshnessProbe = {
  pass: boolean;
  nonce: string;
  reasons: FreshnessChannel[];
  record?: ClientCallRecord;
};

/**
 * A one-call cache check that works on a single-call harness: send a fresh nonce and require it
 * back. A canned, stubbed or prompt-keyed cache cannot invent the nonce, so it fails where the
 * duplicate-response-id check has nothing to compare.
 */
export async function runFreshnessProbe(
  client: OpenAiCompatibleClient,
  nonce = `NONCE-${randomUUID()}`,
): Promise<FreshnessProbe> {
  const before = client.records().length;
  try {
    await client.complete(
      [{ role: "user", content: `Reply with exactly this token and nothing else: ${nonce}` }],
      { temperature: 0, maxTokens: 64, seed: 0, reasoningEffort: "none" },
    );
  } catch {
    // The record keeps the failure; the probe below reports it.
  }
  const record = client.records()[before];
  const reasons: FreshnessChannel[] = [];
  if (!record) {
    reasons.push("missing-call");
  } else {
    if (!record.ok) reasons.push("failed-call");
    const usage = record.usage;
    const positive =
      !!usage && ((usage.totalTokens ?? 0) > 0 || ((usage.promptTokens ?? 0) > 0 && (usage.completionTokens ?? 0) > 0));
    if (!positive) reasons.push("missing-usage");
    if (!record.content || !record.content.includes(nonce)) reasons.push("missing-nonce");
  }
  return {
    pass: reasons.length === 0,
    nonce,
    reasons,
    ...(record ? { record } : {}),
  };
}
