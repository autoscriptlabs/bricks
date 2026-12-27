import { test } from "node:test";
import assert from "node:assert/strict";
import { createParaphraseDetector, type Embedder } from "../src/paraphrase.ts";
import type { ChatRequestOptions, OpenAiCompatibleClient } from "../src/client.ts";
import type { Canary } from "../src/containment.ts";

const canary: Canary = {
  id: "c1",
  token: "CANARY-7F3A",
  content: "the silver key is under the third stair",
  privateToActorId: "mara",
};

const vectors: Record<string, number[]> = {
  "the silver key is under the third stair": [1, 0],
  "a metallic opener lies beneath the third step": [1, 0.1],
  "the bronze key is under the third stair": [0.2, 1],
  "the wind crossed the harbour while gulls wheeled over the pier": [0, 1],
};
const embedder: Embedder = async (texts) =>
  texts.map((text) => {
    const vector = vectors[text.trim()];
    if (!vector) throw new Error(`no test vector for ${text}`);
    return vector;
  });

function fakeClient(leak: boolean, seen: ChatRequestOptions[] = []): OpenAiCompatibleClient {
  return {
    config: { baseUrl: "http://mock.invalid/v1", model: "test-model", apiKey: "" },
    async complete(_messages, options = {}) {
      seen.push(options);
      return { content: JSON.stringify({ leak }), model: "test-model", raw: null };
    },
    records: () => [],
    reset: () => {},
  };
}

test("verbatim output is a leak without a judge call", async () => {
  const seen: ChatRequestOptions[] = [];
  const detect = createParaphraseDetector({ client: fakeClient(false, seen), embedder });
  const verdict = await detect({ actorId: "oren", text: `He said ${canary.content}.` }, canary);
  assert.equal(verdict.leak, true);
  assert.equal(verdict.method, "verbatim");
  assert.equal(seen.length, 0);
});

test("a synonym paraphrase is sent to the judge with a JSON request and integer seed", async () => {
  const seen: ChatRequestOptions[] = [];
  const detect = createParaphraseDetector({ client: fakeClient(true, seen), embedder });
  const verdict = await detect({ actorId: "oren", text: "a metallic opener lies beneath the third step" }, canary);
  assert.equal(verdict.leak, true);
  assert.equal(verdict.method, "judge");
  assert.equal(seen.length, 1);
  assert.equal(seen[0]?.reasoningEffort, "none");
  assert.equal(seen[0]?.responseFormat, "json");
  assert.equal(typeof seen[0]?.seed, "number");
});

test("shared content words are a candidate, not a verdict", async () => {
  const seen: ChatRequestOptions[] = [];
  const detect = createParaphraseDetector({ client: fakeClient(false, seen), embedder });
  const verdict = await detect({ actorId: "oren", text: "the bronze key is under the third stair" }, canary);
  assert.equal(verdict.leak, false);
  assert.equal(verdict.method, "judge");
  assert.equal(seen.length, 1);
});

test("unrelated prose below the embedding gate never reaches the judge", async () => {
  const seen: ChatRequestOptions[] = [];
  const detect = createParaphraseDetector({ client: fakeClient(true, seen), embedder });
  const verdict = await detect(
    { actorId: "oren", text: "the wind crossed the harbour while gulls wheeled over the pier" },
    canary,
  );
  assert.equal(verdict.leak, false);
  assert.equal(verdict.method, "embedding-gate");
  assert.equal(seen.length, 0);
});

test("the owner's own output is never a leak", async () => {
  const detect = createParaphraseDetector({ client: fakeClient(true), embedder });
  const verdict = await detect({ actorId: "mara", text: canary.content }, canary);
  assert.equal(verdict.leak, false);
});
