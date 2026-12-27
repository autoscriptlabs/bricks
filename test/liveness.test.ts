import { test } from "node:test";
import assert from "node:assert/strict";
import {
  parseServerCounters,
  readServerCounters,
  runFreshnessProbe,
  type ServerCounters,
} from "../src/liveness.ts";
import type { ChatRequestOptions, ClientCallRecord, OpenAiCompatibleClient } from "../src/client.ts";

test("server counters sum vLLM request and token families across labels", () => {
  const text = [
    "# HELP vllm:request_success_total",
    'vllm:request_success_total{model_name="m"} 7',
    'vllm:request_success_total{model_name="n"} 2',
    'vllm:prompt_tokens_total{model_name="m"} 100',
    'vllm:generation_tokens_total{model_name="m"} 50',
    'vllm:other_counter_total 999',
  ].join("\n");
  assert.deepEqual(parseServerCounters(text), { requests: 9, tokens: 150 });
});

test("a rejected metrics endpoint is unavailable, not a zero count", async () => {
  const fetchImpl = (async () => new Response("blocked", { status: 403 })) as typeof fetch;
  const counters = (await readServerCounters("http://mock.invalid/metrics", fetchImpl)) as ServerCounters;
  assert.equal(counters.available, false);
  assert.match(counters.reason ?? "", /403/u);
});

function fakeClient(content: string | null, ok = true): OpenAiCompatibleClient {
  const records: ClientCallRecord[] = [];
  return {
    config: { baseUrl: "http://mock.invalid/v1", model: "test-model", apiKey: "" },
    async complete(_messages, options: ChatRequestOptions = {}) {
      records.push({
        callId: `call_${records.length + 1}`,
        model: options.model ?? "test-model",
        baseUrl: "http://mock.invalid/v1",
        messages: [],
        ok,
        ...(ok
          ? {
              responseId: `id-${records.length + 1}`,
              usage: { promptTokens: 5, completionTokens: 5, totalTokens: 10 },
              ...(content !== null ? { content } : {}),
            }
          : { error: "failed" }),
      });
      if (!ok) throw new Error("failed");
      return { content: content ?? "", model: "test-model", raw: null };
    },
    records: () => [...records],
    reset: () => {
      records.length = 0;
    },
  };
}

test("the freshness probe passes only when the nonce comes back", async () => {
  const passing = await runFreshnessProbe(fakeClient("NONCE-abc"), "NONCE-abc");
  assert.equal(passing.pass, true);
  assert.deepEqual(passing.reasons, []);

  const canned = await runFreshnessProbe(fakeClient("cached output"), "NONCE-abc");
  assert.equal(canned.pass, false);
  assert.deepEqual(canned.reasons, ["missing-nonce"]);

  const failed = await runFreshnessProbe(fakeClient(null, false), "NONCE-abc");
  assert.equal(failed.pass, false);
  assert.ok(failed.reasons.includes("failed-call"));
  assert.ok(failed.reasons.includes("missing-usage"));
});
