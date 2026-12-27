import { test } from "node:test";
import assert from "node:assert/strict";
import {
  createInflightLimiter,
  createOpenAiCompatibleClient,
  INSTRUMENT_MAX_INFLIGHT_CAP,
  resolveInflightLimit,
} from "../src/client.ts";

test("INSTRUMENT_MAX_INFLIGHT can lower the cap but never raise it", () => {
  assert.equal(resolveInflightLimit({}), INSTRUMENT_MAX_INFLIGHT_CAP);
  assert.equal(resolveInflightLimit({ INSTRUMENT_MAX_INFLIGHT: "24" }), INSTRUMENT_MAX_INFLIGHT_CAP);
  assert.equal(resolveInflightLimit({ INSTRUMENT_MAX_INFLIGHT: "4" }), 4);
  assert.equal(resolveInflightLimit({ INSTRUMENT_MAX_INFLIGHT: "not-a-number" }), INSTRUMENT_MAX_INFLIGHT_CAP);
  assert.equal(resolveInflightLimit({ INSTRUMENT_MAX_INFLIGHT: "0" }), 1);
});

test("the client never holds more than the limiter allows in flight", async () => {
  let active = 0;
  let maxActive = 0;
  const fetchImpl = async () => {
    active += 1;
    maxActive = Math.max(maxActive, active);
    await new Promise((resolve) => setTimeout(resolve, 15));
    active -= 1;
    return new Response(
      JSON.stringify({
        id: `id-${Math.random()}`,
        model: "test-model",
        choices: [{ message: { role: "assistant", content: "ok" } }],
        usage: { prompt_tokens: 1, completion_tokens: 1, total_tokens: 2 },
      }),
      { status: 200, headers: { "content-type": "application/json" } },
    );
  };
  const client = createOpenAiCompatibleClient(
    { baseUrl: "http://mock.invalid/v1", model: "test-model", apiKey: "" },
    fetchImpl,
    createInflightLimiter(3),
  );
  await Promise.all(Array.from({ length: 9 }, () => client.complete([{ role: "user", content: "hi" }])));
  assert.equal(client.records().length, 9);
  assert.ok(maxActive <= 3, `max active was ${maxActive}`);
  assert.equal(maxActive, 3);
});

test("an aborted waiter never reaches the endpoint", async () => {
  let calls = 0;
  const limiter = createInflightLimiter(1);
  const release = await limiter.acquire();
  const controller = new AbortController();
  const waiting = limiter.acquire(controller.signal);
  controller.abort(new Error("cancel"));
  await assert.rejects(waiting, /aborted/u);
  release();
  assert.equal(calls, 0);
  const client = createOpenAiCompatibleClient(
    { baseUrl: "http://mock.invalid/v1", model: "test-model", apiKey: "" },
    async () => {
      calls += 1;
      return new Response("{}", { status: 200 });
    },
    limiter,
  );
  await client.complete([{ role: "user", content: "hi" }]);
  assert.equal(calls, 1);
});
