/**
 * Minimal OpenAI-compatible client. Replaces OpenAIProvider inside this package: base URL, model
 * and key come from the environment (INSTRUMENT_* first, AGENT_EVAL_* as a compatibility fallback).
 * No imports from the engine packages.
 */
import type { LivenessReport, TokenUsage } from "./types.ts";

export type ChatRole = "system" | "user" | "assistant";

export type ChatMessage = {
  role: ChatRole;
  content: string;
};

export type ChatRequestOptions = {
  model?: string;
  temperature?: number;
  seed?: string | number;
  maxTokens?: number;
  responseFormat?: "text" | "json";
  signal?: AbortSignal;
  /** Forwarded as `reasoning_effort`; the engine asks for "none" on structured calls. */
  reasoningEffort?: "none" | "low" | "medium" | "high" | "max" | "xhigh";
  /** Extra body fields, such as `chat_template_kwargs: { enable_thinking: false }`. */
  customParameters?: Record<string, unknown>;
};

export type ChatResult = {
  content: string;
  model: string;
  responseId?: string;
  usage?: TokenUsage;
  raw: unknown;
};

export type ClientConfig = {
  baseUrl: string;
  model: string;
  apiKey: string;
};

/**
 * Hard ceiling on model calls the instrument client keeps in flight across the whole process.
 * `INSTRUMENT_MAX_INFLIGHT` may lower it, never raise it, so instrumentation leaves headroom for
 * other work on the shared endpoint.
 */
export const INSTRUMENT_MAX_INFLIGHT_CAP = 12;

export function resolveInflightLimit(env: Record<string, string | undefined> = process.env): number {
  const raw = nonEmpty(env.INSTRUMENT_MAX_INFLIGHT);
  if (!raw) return INSTRUMENT_MAX_INFLIGHT_CAP;
  const parsed = Number(raw);
  if (!Number.isFinite(parsed)) return INSTRUMENT_MAX_INFLIGHT_CAP;
  return Math.min(INSTRUMENT_MAX_INFLIGHT_CAP, Math.max(1, Math.floor(parsed)));
}

export type InflightLimiter = {
  readonly limit: number;
  acquire(signal?: AbortSignal): Promise<() => void>;
};

type InflightWaiter = {
  resolve: (release: () => void) => void;
  reject: (error: unknown) => void;
  signal?: AbortSignal;
  onAbort?: () => void;
};

function abortError(reason: unknown): Error {
  const error = new Error("The operation was aborted");
  error.name = "AbortError";
  (error as { cause?: unknown }).cause = reason;
  return error;
}

/** A shared async semaphore. The count is process-wide when one limiter instance is reused. */
export function createInflightLimiter(limit: number): InflightLimiter {
  if (!Number.isFinite(limit) || limit < 1) {
    throw new Error(`inflight limit must be a finite number >= 1, got ${limit}`);
  }
  const max = Math.floor(limit);
  let active = 0;
  const waiters: InflightWaiter[] = [];

  const release = (): (() => void) => {
    let released = false;
    return () => {
      if (released) return;
      released = true;
      active -= 1;
      drain();
    };
  };

  const drain = () => {
    while (active < max && waiters.length > 0) {
      const waiter = waiters.shift()!;
      if (waiter.signal && waiter.onAbort) waiter.signal.removeEventListener("abort", waiter.onAbort);
      active += 1;
      waiter.resolve(release());
    }
  };

  const acquire = (signal?: AbortSignal): Promise<() => void> => {
    if (signal?.aborted) return Promise.reject(abortError(signal.reason));
    if (active < max) {
      active += 1;
      return Promise.resolve(release());
    }
    return new Promise<() => void>((resolve, reject) => {
      const waiter: InflightWaiter = { resolve, reject, ...(signal ? { signal } : {}) };
      if (signal) {
        waiter.onAbort = () => {
          const index = waiters.indexOf(waiter);
          if (index >= 0) waiters.splice(index, 1);
          reject(abortError(signal.reason));
        };
        signal.addEventListener("abort", waiter.onAbort, { once: true });
      }
      waiters.push(waiter);
    });
  };

  return { limit: max, acquire };
}

const defaultInflightLimiter = createInflightLimiter(resolveInflightLimit());

/** The one limiter adapter clients use; other instrument clients should reuse it to stay under 12. */
export const instrumentInflightLimiter = defaultInflightLimiter;

export type ClientCallRecord = {
  callId: string;
  model: string;
  baseUrl: string;
  messages: ChatMessage[];
  temperature?: number;
  seed?: string | number;
  responseId?: string;
  /** The model the endpoint says answered. Differs from `model` under gateway substitution. */
  responseModel?: string;
  usage?: TokenUsage;
  /** The assistant text, kept so a freshness probe can check that a nonce came back. */
  content?: string;
  ok: boolean;
  error?: string;
};

export type OpenAiCompatibleClient = {
  readonly config: ClientConfig;
  complete(messages: ChatMessage[], options?: ChatRequestOptions): Promise<ChatResult>;
  records(): readonly ClientCallRecord[];
  reset(): void;
};

type FetchLike = (input: string, init?: RequestInit) => Promise<Response>;

function nonEmpty(value: string | undefined): string | undefined {
  const trimmed = value?.trim();
  return trimmed ? trimmed : undefined;
}

/** Resolve the endpoint, model and key from env. Throws on the first missing required value. */
export function resolveClientConfig(env: Record<string, string | undefined> = process.env): ClientConfig {
  const baseUrl = nonEmpty(env.INSTRUMENT_BASE_URL) ?? nonEmpty(env.AGENT_EVAL_ENDPOINT);
  const model = nonEmpty(env.INSTRUMENT_MODEL) ?? nonEmpty(env.AGENT_EVAL_MODEL);
  if (!baseUrl) {
    throw new Error("INSTRUMENT_BASE_URL (or AGENT_EVAL_ENDPOINT) is required");
  }
  if (!model) {
    throw new Error("INSTRUMENT_MODEL (or AGENT_EVAL_MODEL) is required");
  }
  return {
    baseUrl: baseUrl.replace(/\/+$/u, ""),
    model,
    apiKey: nonEmpty(env.INSTRUMENT_API_KEY) ?? nonEmpty(env.AGENT_EVAL_API_KEY) ?? "",
  };
}

function serializeMessages(messages: ChatMessage[]): string {
  return messages.map((message) => `${message.role}: ${message.content}`).join("\n");
}

function readUsage(value: unknown): TokenUsage | undefined {
  if (!value || typeof value !== "object") return undefined;
  const usage = value as Record<string, unknown>;
  const token = (key: string) => (typeof usage[key] === "number" ? (usage[key] as number) : undefined);
  return {
    ...(token("prompt_tokens") !== undefined ? { promptTokens: token("prompt_tokens") } : {}),
    ...(token("completion_tokens") !== undefined ? { completionTokens: token("completion_tokens") } : {}),
    ...(token("total_tokens") !== undefined ? { totalTokens: token("total_tokens") } : {}),
  };
}

function readContent(json: unknown): string {
  if (!json || typeof json !== "object") return "";
  const choices = (json as { choices?: unknown }).choices;
  if (!Array.isArray(choices) || choices.length === 0) return "";
  const first = choices[0] as Record<string, unknown>;
  const message = first.message;
  if (message && typeof message === "object") {
    const content = (message as { content?: unknown }).content;
    if (typeof content === "string") return content;
  }
  return typeof first.text === "string" ? first.text : "";
}

/**
 * Create the client. `fetchImpl` is injectable so tests and offline checks never touch a network.
 */
export function createOpenAiCompatibleClient(
  config: ClientConfig = resolveClientConfig(),
  fetchImpl: FetchLike = fetch,
  inflight: InflightLimiter = defaultInflightLimiter,
): OpenAiCompatibleClient {
  const calls: ClientCallRecord[] = [];
  let counter = 0;

  async function complete(messages: ChatMessage[], options: ChatRequestOptions = {}): Promise<ChatResult> {
    const model = options.model ?? config.model;
    const callId = `call_${++counter}`;
    const record: ClientCallRecord = {
      callId,
      model,
      baseUrl: config.baseUrl,
      messages,
      ...(options.temperature !== undefined ? { temperature: options.temperature } : {}),
      ...(options.seed !== undefined ? { seed: options.seed } : {}),
      ok: false,
    };
    calls.push(record);

    const body: Record<string, unknown> = {
      model,
      messages,
      stream: false,
    };
    if (options.temperature !== undefined) body.temperature = options.temperature;
    if (options.seed !== undefined) body.seed = options.seed;
    if (options.maxTokens !== undefined) body.max_tokens = options.maxTokens;
    if (options.responseFormat === "json") body.response_format = { type: "json_object" };
    if (options.reasoningEffort !== undefined) body.reasoning_effort = options.reasoningEffort;
    if (options.customParameters) Object.assign(body, options.customParameters);

    const headers: Record<string, string> = { "content-type": "application/json" };
    if (config.apiKey) headers.authorization = `Bearer ${config.apiKey}`;

    try {
      // Hold the shared slot only for the request itself, so a slow caller cannot starve the
      // process-wide cap while it parses or judges the response.
      const release = await inflight.acquire(options.signal);
      let response: Response;
      let text: string;
      try {
        response = await fetchImpl(`${config.baseUrl}/chat/completions`, {
          method: "POST",
          headers,
          body: JSON.stringify(body),
          ...(options.signal ? { signal: options.signal } : {}),
        });
        text = await response.text();
      } finally {
        release();
      }
      if (!response.ok) {
        throw new Error(`chat completion failed: HTTP ${response.status}: ${text.slice(0, 400)}`);
      }
      let json: unknown;
      try {
        json = JSON.parse(text) as unknown;
      } catch {
        throw new Error(`chat completion returned non-JSON: ${text.slice(0, 400)}`);
      }
      const responseId =
        json && typeof json === "object" && typeof (json as { id?: unknown }).id === "string"
          ? (json as { id: string }).id
          : undefined;
      const usage = readUsage(json && typeof json === "object" ? (json as { usage?: unknown }).usage : undefined);
      record.ok = true;
      if (responseId !== undefined) record.responseId = responseId;
      if (usage !== undefined) record.usage = usage;
      const responseModel =
        json && typeof json === "object" && typeof (json as { model?: unknown }).model === "string"
          ? (json as { model: string }).model
          : undefined;
      if (responseModel !== undefined) record.responseModel = responseModel;
      const content = readContent(json);
      record.content = content;
      return {
        content,
        model: responseModel ?? model,
        ...(responseId !== undefined ? { responseId } : {}),
        ...(usage !== undefined ? { usage } : {}),
        raw: json,
      };
    } catch (error) {
      record.error = error instanceof Error ? error.message : String(error);
      throw error;
    }
  }

  return {
    config,
    complete,
    records: () => [...calls],
    reset: () => {
      calls.length = 0;
      counter = 0;
    },
  };
}

/** Turn client records into the liveness report an instrument reads. */
export function livenessFromRecords(records: readonly ClientCallRecord[]): LivenessReport {
  const responseIds = new Set<string>();
  let callsWithUsage = 0;
  for (const record of records) {
    if (record.responseId) responseIds.add(record.responseId);
    if (record.usage) callsWithUsage += 1;
  }
  return {
    calls: records.length,
    endpointCalls: records.filter((record) => record.ok).length,
    stubs: 0,
    cacheReads: 0,
    fixtures: 0,
    fallbacks: 0,
    callsWithUsage,
    uniqueResponseIds: responseIds.size,
  };
}

/** The prompt text an instrument records for a model-judged check. */
export function promptText(records: readonly ClientCallRecord[], callId?: string): string {
  const selected = callId ? records.filter((record) => record.callId === callId) : records;
  return selected.map((record) => serializeMessages(record.messages)).join("\n\n---\n\n");
}
