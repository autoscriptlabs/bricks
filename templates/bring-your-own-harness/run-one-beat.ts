import { createTemplateAdapter } from "./adapter.ts";

const adapter = createTemplateAdapter();
const result = await adapter.runBeat({
  chatId: "demo",
  beatIndex: 0,
  playerInput: "We step into the rain.",
  persona: { id: "you", name: "You" },
  roster: [{ id: "mara", name: "Mara" }],
  location: "the harbour",
});

console.log(
  JSON.stringify(
    {
      adapter: adapter.name,
      prose: result.rendered.prose,
      turns: result.rendered.turns,
      resolveRecords: result.resolveRecords.length,
      liveness: result.liveness,
    },
    null,
    2,
  ),
);
