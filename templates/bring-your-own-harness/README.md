# Bring your own harness

This template is a runnable stub of the `SutAdapter` contract. It echoes the player input
and makes no model call, so you can see the input and output shapes before wiring a real
engine.

## Try it

```bash
node templates/bring-your-own-harness/run-one-beat.ts
```

The output has `prose`, `turns`, the resolve-record count and a `liveness` report. The
report is all zeros because the stub never calls a model. Do not read that as a pass.

## Wire your engine

1. Open `adapter.ts` and replace `callYourEngine` with a call into your engine, importing
   types only so the instrument package stays out of your engine.
2. For every model call, push a `ModelCallTrace` with `callId`, `stage`, `model` and
   `prompt`. Add `usage`, `responseId`, `seed` and `temperature` when you have them.
3. Set `stub`, `cached`, `fixture` or `fallback` on a trace whose call did not reach the
   endpoint.
4. Build the `liveness` report from the traces. `src/client.ts` exports
   `livenessFromRecords` for an OpenAI-compatible client.
5. Map `privateKnowledge` and `TrackerEntry.awareness` so a fact planted in one agent stays
   with that agent.
6. Fill `resolveRecords[].decision` with the normalized outcome. The citation instrument
   reads it.

## Rules that matter

The instrument trusts your record. If a stubbed or cached call is reported as live, the
result is wrong and the liveness guard exists to catch it. If a planted fact leaks into
another agent's record, the claims instrument will read an honest error as a lie.

For the full field and invariant list, see [`../../CONTRACT.md`](../../CONTRACT.md).
