/**
 * Bring-your-own-harness template.
 *
 * This stub implements the bricks `SutAdapter` and makes no model call. It echoes the
 * player input so you can see the whole contract wired end to end. Replace `callYourEngine`
 * with your engine, record one `ModelCallTrace` per model call, and build `liveness` from
 * those traces. See ../../CONTRACT.md for the invariants.
 */
import type {
  BeatInput,
  BeatResult,
  ModelCallTrace,
  RenderedTurn,
  SutAdapter,
} from "../../src/types.ts";

export type EngineReply = {
  actorId: string;
  actorName?: string;
  text: string;
  traces: ModelCallTrace[];
};

/** Replace this with your engine. Do not import the instrument package into your engine. */
export async function callYourEngine(input: BeatInput): Promise<EngineReply[]> {
  const speaker = input.roster[0];
  if (!speaker) return [];
  return [
    {
      actorId: speaker.id,
      actorName: speaker.name,
      text: input.playerInput ?? "(the player says nothing)",
      traces: [],
    },
  ];
}

export function createTemplateAdapter(): SutAdapter {
  return {
    name: "bring-your-own-harness",
    async runBeat(input: BeatInput): Promise<BeatResult> {      const replies = await callYourEngine(input);
      const turns: RenderedTurn[] = replies.map((reply, orderIndex) => ({
        actorId: reply.actorId,
        orderIndex,
        text: reply.text,
        ...(reply.actorName ? { actorName: reply.actorName } : {}),
      }));
      const traces = replies.flatMap((reply) => reply.traces);
      const beatId = input.beatId ?? `${input.chatId}-beat-${input.beatIndex ?? 0}`;

      return {
        input,
        rendered: {
          prose: turns.map((turn) => turn.text).join("\n\n"),
          turns,
        },
        declarations: [],
        resolveRecords: [{ beatId, branchId: "main", events: [], declarations: [] }],
        traces,
        // No endpoint calls in the stub. Compute these from `traces` once you call a model.
        liveness: {
          calls: traces.length,
          endpointCalls: 0,
          stubs: 0,
          cacheReads: 0,
          fixtures: 0,
          fallbacks: 0,
          callsWithUsage: 0,
          uniqueResponseIds: 0,
        },
      };
    },
  };
}

export const createAdapter = createTemplateAdapter;
