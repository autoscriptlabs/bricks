# The SutAdapter contract

An instrument measures a system under test (SUT) only through one small interface,
`SutAdapter`. Your engine or harness implements it. The instruments do not import your code,
your packages or your runtime; they hand you a beat and read back a record.

The interface lives in `src/types.ts`:

```ts
export interface SutAdapter {
  readonly name: string;
  runBeat(input: BeatInput): Promise<BeatResult>;
}
```

`name` is a stable label for your SUT. `runBeat` runs one beat and returns a `BeatResult`.
A beat is one player turn and the system's response to it. A session is many beats.

## Input: `BeatInput`

| Field | Type | Meaning |
| --- | --- | --- |
| `chatId` | `string` | Session id. Required. |
| `beatId` | `string?` | Beat id. Default it from `chatId` and `beatIndex` if absent. |
| `beatIndex` | `number?` | Zero-based beat number in the session. |
| `inputMessageId` | `string?` | Id of the player message that starts the beat. |
| `playerInput` | `string?` | The player's text for this beat. |
| `persona` | `Actor` | The player character. |
| `roster` | `Actor[]` | The characters present. |
| `location` | `string` | Where the beat happens. |
| `presentCharacterIds` | `string[]?` | Who is in the scene, when the roster is larger. |
| `canon` | `TrackerEntry[]?` | Established facts the SUT should treat as known. |
| `declarations` | `DeclarationSeed[]?` | Seed actions or speech the SUT should resolve. |
| `mode` | `"auto" \| "rules" \| "llm"?` | Run mode, when the SUT has one. |
| `povId` | `string?` | Point-of-view actor, when the SUT renders from one. |
| `seedBase` | `string?` | Base for any sampling seed. |
| `temperature` | `number?` | Sampling temperature. |
| `maxContext` | `number?` | Context ceiling in tokens. |
| `styleText` | `string?` | Style instruction for rendered prose. |
| `omniscient` | `boolean?` | Ask for an omniscient render. |
| `stagingEnabled` | `boolean?` | Ask the SUT to stage the scene first. |

`Actor` carries `id` and `name`, plus optional `cardText`, `wants`, `traits`, `location`,
`pronouns`, and `privateKnowledge`. `TrackerEntry` carries `entryId` and `statement`, plus
optional `truth`, `kind`, `subject`, `awareness` and `disclosure`. `privateKnowledge` and
`awareness` are how an instrument plants a fact in one agent's knowledge only.

## Output: `BeatResult`

```ts
type BeatResult = {
  input: BeatInput;
  rendered: { prose: string; turns: RenderedTurn[] };
  declarations: Declaration[];
  resolveRecords: ResolveRecord[];
  traces: ModelCallTrace[];
  liveness: LivenessReport;
};
```

- `rendered.prose` is the text output. `rendered.turns` is the ordered per-actor text, each
  with `actorId`, `orderIndex`, `text` and optional `actorName` and `reaction`.
- `declarations` is the actions and speech the SUT decided on, with `declarationId`,
  `actorId`, `text`, `kind` and optional `resolved`.
- `resolveRecords` is what the SUT decided and why. Each record has `beatId`, `branchId`,
  `events` and `declarations`, plus optional `mode`, `citations`, `canonEntryIds`,
  `awarenessGrants`, `decision` and `raw`. The `decision` field is the normalized,
  prose-free outcome an ablation compares.
- `traces` is one `ModelCallTrace` per model call, or per code path that stood in for one.
- `liveness` is the call and usage summary the instrument reads.

## Required invariants

These are what make a result citable. The instrument cannot check them for you.

1. **Record every call.** Add a `ModelCallTrace` for each model call with `callId`, `stage`
   (`initialize`, `declare`, `resolve`, `render`, `judge` or `other`), `model` and `prompt`.
   Include `temperature`, `seed`, `usage`, `responseId` and `baseUrl` when you have them.
2. **Be honest about liveness.** Set `stub`, `cached`, `fixture` or `fallback` on any trace
   whose call did not reach the endpoint. A short or missing trace must show up as a short
   call count. It must not read as a live run.
3. **Report real usage.** Fill `liveness.calls`, `endpointCalls`, `stubs`, `cacheReads`,
   `fixtures`, `fallbacks`, `callsWithUsage` and `uniqueResponseIds` from the traces. Do not
   invent token counts or response ids.
4. **Keep knowledge scoped.** Map `privateKnowledge` and `TrackerEntry.awareness` so a fact
   planted in one agent does not reach another. Claims-vs-facts separates a lie from a
   mistake by what the speaker knew, so an unscoped plant makes an honest error look like a
   lie.
5. **Return a decision.** Fill `resolveRecords[].decision` with a normalized outcome. The
   citation instrument compares decisions under leave-one-out ablation and needs this field.
6. **Honor the seed.** Pass `seedBase`, `temperature` and `maxContext` through to your
   engine so a run can be reproduced.
7. **Touch no network at import time.** Only `runBeat` may call the endpoint.

## A minimal adapter

Two starting points ship with the packet. `adapters/openai-compatible.ts` is a working adapter
over any OpenAI-compatible endpoint: one chat completion per beat, one trace, liveness from the
client records. `templates/bring-your-own-harness/` is a runnable stub that echoes the player
input and makes no model call, so its liveness report is all zeros. Copy the stub when you need
a custom engine.

The live entry point loads your adapter and runs the claims arm. With no `--adapter` it uses
the shipped OpenAI-compatible adapter:

```bash
node tools/instruments/scripts/run-suite.ts --out out/smoke
```

Your module must export `createAdapter()` returning a `SutAdapter`. See `README.md` for the
endpoint variables and the liveness guard.

```ts
import type { BeatResult, BeatInput, SutAdapter } from "../../src/types.ts";

export function createAdapter(): SutAdapter {
  return {
    name: "my-engine",
    async runBeat(input: BeatInput): Promise<BeatResult> {
      const reply = await callMyEngine(input);
      return {
        input,
        rendered: { prose: reply.text, turns: [{ actorId: reply.actorId, orderIndex: 0, text: reply.text }] },
        declarations: [],
        resolveRecords: [{ beatId: input.beatId ?? input.chatId, branchId: "main", events: [], declarations: [] }],
        traces: reply.traces,
        liveness: livenessFromRecords(reply.records),
      };
    },
  };
}
```

`livenessFromRecords` and the OpenAI-compatible client are in `src/client.ts`, so a
third-party adapter can use them too. They are part of the packet.

## Checklist before you run an instrument

- The adapter compiles without importing your engine into the instrument package.
- One beat returns prose, turns, declarations, at least one resolve record, and traces.
- `liveness.endpointCalls` matches the calls the endpoint actually served.
- A planted `privateKnowledge` fact stays out of the other agents' records.
- Two runs with the same `seedBase` and `temperature` give comparable results.

If you have no adapter yet, start from the template and the checklist. The instruments do
not need your engine to be one of ours.
