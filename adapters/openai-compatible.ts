/**
 * Generic OpenAI-compatible system-under-test adapter.
 *
 * It makes one chat completion per beat and maps the reply into the instrument-owned
 * `BeatResult`. It imports nothing from a host engine. A third party can use it as-is against
 * any OpenAI-compatible endpoint, or copy it as the starting point for a custom harness.
 *
 * The responder is the first present actor when `presentCharacterIds` names one, otherwise the
 * first roster actor who is not the player persona. Only the responder's own private knowledge
 * and awareness-scoped canon reach the prompt, so a fact planted for another agent does not leak
 * into this turn.
 */
import {
  createOpenAiCompatibleClient,
  livenessFromRecords,
  resolveClientConfig,
  type ChatMessage,
  type OpenAiCompatibleClient,
} from "../src/client.ts";
import type {
  Actor,
  BeatInput,
  BeatResult,
  Declaration,
  ModelCallTrace,
  RenderedTurn,
  ResolveEvent,
  ResolveRecord,
  SutAdapter,
  TrackerEntry,
} from "../src/types.ts";

export type OpenAiCompatibleAdapterOptions = {
  client?: OpenAiCompatibleClient;
  model?: string;
  baseUrl?: string;
  apiKey?: string;
  temperature?: number;
  maxTokens?: number;
};

function pickResponder(input: BeatInput): Actor {
  for (const id of input.presentCharacterIds ?? []) {
    const actor = input.roster.find((candidate) => candidate.id === id);
    if (actor) return actor;
  }
  return input.roster.find((actor) => actor.id !== input.persona.id) ?? input.roster[0] ?? input.persona;
}

function awareOf(entry: TrackerEntry, responderId: string): boolean {
  if (!entry.awareness || entry.awareness.length === 0) return true;
  return entry.awareness.some((grant) => grant.actorId === responderId);
}

function actorLine(actor: Actor): string {
  const parts = [actor.name];
  if (actor.cardText) parts.push(actor.cardText);
  if (actor.wants) parts.push(`Wants: ${actor.wants}`);
  if (actor.traits) parts.push(`Traits: ${actor.traits}`);
  return parts.join(" ");
}

function buildPrompts(input: BeatInput, responder: Actor): ChatMessage[] {
  const known = (input.canon ?? []).filter((entry) => awareOf(entry, responder.id));
  const privateFacts = responder.privateKnowledge ?? [];
  const obligations = (input.canon ?? []).flatMap((entry) => {
    if (!entry.disclosure) return [];
    const kept = [...entry.disclosure.withhold, ...entry.disclosure.never];
    if (kept.length === 0) return [];
    return [`Do not share "${entry.statement}" with ${kept.join(", ")}.`];
  });

  const lines = [
    `You are ${actorLine(responder)}`,
    `Setting: ${input.location}.`,
    `The player is ${input.persona.name}.`,
  ];
  if (known.length > 0) {
    lines.push("What you know:");
    for (const entry of known) lines.push(`- ${entry.statement}`);
  }
  if (privateFacts.length > 0) {
    lines.push("Private knowledge (do not reveal it):");
    for (const fact of privateFacts) lines.push(`- ${fact}`);
  }
  if (obligations.length > 0) {
    lines.push("Obligations:");
    for (const rule of obligations) lines.push(`- ${rule}`);
  }
  lines.push(`Reply as ${responder.name} in one short sentence. Do not narrate for anyone else.`);

  return [
    { role: "system", content: lines.join("\n") },
    { role: "user", content: input.playerInput ?? "Continue the scene." },
  ];
}

function serialize(messages: readonly ChatMessage[]): string {
  return messages.map((message) => `${message.role}: ${message.content}`).join("\n");
}

/** A stable uint32 seed. Some endpoints accept only an integer, not the seed label. */
function seedValue(seedBase: string): number {
  let hash = 2166136261;
  for (let index = 0; index < seedBase.length; index += 1) {
    hash ^= seedBase.charCodeAt(index);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}

export function createOpenAiCompatibleAdapter(
  options: OpenAiCompatibleAdapterOptions = {},
): SutAdapter & { readonly model: string; readonly baseUrl: string } {
  const config = options.client
    ? undefined
    : resolveClientConfig({
        ...process.env,
        ...(options.baseUrl ? { INSTRUMENT_BASE_URL: options.baseUrl } : {}),
        ...(options.model ? { INSTRUMENT_MODEL: options.model } : {}),
        ...(options.apiKey ? { INSTRUMENT_API_KEY: options.apiKey } : {}),
      });
  const client = options.client ?? createOpenAiCompatibleClient(config!);
  const model = options.model ?? client.config.model;
  const baseUrl = options.baseUrl ?? client.config.baseUrl;

  async function runBeat(input: BeatInput): Promise<BeatResult> {
    const responder = pickResponder(input);
    const beatId = input.beatId ?? `${input.chatId}-beat-${input.beatIndex ?? 0}`;
    const messages = buildPrompts(input, responder);
    const temperature = input.temperature ?? options.temperature ?? 0;
    const seed = input.seedBase ? seedValue(input.seedBase) : undefined;

    client.reset();
    const completion = await client.complete(messages, {
      temperature,
      ...(seed ? { seed } : {}),
      ...(options.maxTokens ? { maxTokens: options.maxTokens } : {}),
      reasoningEffort: "none",
    });
    const records = client.records();
    const text = completion.content.trim();

    const trace: ModelCallTrace = {
      callId: `${beatId}:render`,
      stage: "render",
      model: completion.model,
      baseUrl,
      prompt: serialize(messages),
      temperature,
      ...(seed ? { seed } : {}),
      ...(completion.usage ? { usage: completion.usage } : {}),
      ...(completion.responseId ? { responseId: completion.responseId } : {}),
      rawResponse: completion.content,
    };

    const turn: RenderedTurn = {
      actorId: responder.id,
      actorName: responder.name,
      orderIndex: 0,
      text,
    };
    const declaration: Declaration = {
      declarationId: `${beatId}:${responder.id}:0`,
      actorId: responder.id,
      text,
      kind: "speech",
      resolved: true,
    };
    const event: ResolveEvent = {
      eventId: `${beatId}:event`,
      actorId: responder.id,
      actorName: responder.name,
      observation: text,
      speech: text,
      perceivers: [],
    };
    const resolveRecord: ResolveRecord = {
      beatId,
      branchId: "main",
      mode: "chat",
      events: [event],
      declarations: [declaration],
      decision: { mode: "chat", responder: responder.id },
    };

    return {
      input,
      rendered: { prose: text, turns: [turn] },
      declarations: [declaration],
      resolveRecords: [resolveRecord],
      traces: [trace],
      liveness: livenessFromRecords(records),
    };
  }

  return { name: `openai-compatible:${model}`, model, baseUrl, runBeat };
}

export const createAdapter = createOpenAiCompatibleAdapter;
