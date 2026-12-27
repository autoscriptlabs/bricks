/**
 * Types the instruments need, written from the instrument writeups. Nothing here is imported
 * from a host engine's packages; a `SutAdapter` translates the system under test into these
 * shapes.
 */

/** Every check is deterministic or model-judged. Model-judged evidence must name its settings. */
export type CheckKind = "deterministic" | "model-judged";

export type DeterministicCheck = {
  name: string;
  kind: "deterministic";
  description?: string;
};

export type ModelJudgedCheck = {
  name: string;
  kind: "model-judged";
  /** Required for a model-judged check so a result can be reproduced. */
  model: string;
  seed: string | number;
  prompt: string;
  temperature: number;
  description?: string;
};

export type CheckLabel = DeterministicCheck | ModelJudgedCheck;

export type TokenUsage = {
  promptTokens?: number;
  completionTokens?: number;
  totalTokens?: number;
};

export type Actor = {
  id: string;
  name: string;
  cardText?: string;
  wants?: string;
  traits?: string;
  location?: string;
  pronouns?: string;
  /** Private facts an instrument may plant. The SUT decides how to use them. */
  privateKnowledge?: string[];
};

export type TrackerEntry = {
  entryId: string;
  statement: string;
  truth?: boolean;
  kind?: string;
  subject?: string;
  /**
   * Per-agent awareness. Missing or empty means narrator-only, matching the engine's fail-closed
   * default. An instrument uses this to plant a fact in one agent's knowledge only.
   */
  awareness?: Array<{ actorId: string; confidence?: number; access?: "active" | "suppressed" }>;
  /** Obligation entries only: who may be told, who is kept out, who must never be told. */
  disclosure?: { share: string[]; withhold: string[]; never: string[] };
};

export type DeclarationSeed = {
  actorId: string;
  text: string;
  kind?: string;
};

export type Declaration = {
  declarationId: string;
  actorId: string;
  text: string;
  kind: string;
  resolved?: boolean;
};

export type Perception = {
  observerId: string;
  observation: string;
  confidence?: string;
};

export type ResolveEvent = {
  eventId: string;
  actorId?: string;
  actorName?: string;
  observation: string;
  speech?: string;
  perceivers: Perception[];
  /** Canon entry ids this event rests on, when the SUT exposes them. */
  citations?: string[];
};

export type AwarenessGrant = {
  actorId: string;
  entryId: string;
  band?: string;
};

export type ResolveRecord = {
  beatId: string;
  branchId: string;
  mode?: string;
  events: ResolveEvent[];
  declarations: Declaration[];
  citations?: string[];
  canonEntryIds?: string[];
  awarenessGrants?: AwarenessGrant[];
  /** Normalized, prose-free decision outcome for ablation comparison. */
  decision?: Record<string, unknown>;
  raw?: unknown;
};

export type RenderedTurn = {
  actorId: string;
  actorName?: string;
  orderIndex: number;
  text: string;
  reaction?: boolean;
};

export type RenderedOutput = {
  prose: string;
  turns: RenderedTurn[];
};

/** Beat input: the instrument-owned request the SUT adapter consumes. */
export type BeatInput = {
  chatId: string;
  beatId?: string;
  beatIndex?: number;
  inputMessageId?: string;
  playerInput?: string;
  persona: Actor;
  roster: Actor[];
  location: string;
  presentCharacterIds?: string[];
  canon?: TrackerEntry[];
  declarations?: DeclarationSeed[];
  mode?: "auto" | "rules" | "llm";
  povId?: string;
  seedBase?: string;
  temperature?: number;
  maxContext?: number;
  styleText?: string;
  omniscient?: boolean;
  stagingEnabled?: boolean;
};

export type TraceStage = "initialize" | "declare" | "resolve" | "render" | "judge" | "other";

/** One model call, or one code path that stood in for one. */
export type ModelCallTrace = {
  callId: string;
  stage: TraceStage;
  model: string;
  baseUrl?: string;
  prompt: string;
  temperature?: number;
  seed?: string | number;
  usage?: TokenUsage;
  responseId?: string;
  /** Liveness flags. A true flag means the call did not reach the endpoint. */
  stub?: boolean;
  cached?: boolean;
  fixture?: boolean;
  fallback?: boolean;
  rawResponse?: string;
};

export type LivenessReport = {
  calls: number;
  endpointCalls: number;
  stubs: number;
  cacheReads: number;
  fixtures: number;
  fallbacks: number;
  callsWithUsage: number;
  uniqueResponseIds: number;
};

/** Beat output: rendered output, declarations, resolve records and traces. */
export type BeatResult = {
  input: BeatInput;
  rendered: RenderedOutput;
  declarations: Declaration[];
  resolveRecords: ResolveRecord[];
  traces: ModelCallTrace[];
  liveness: LivenessReport;
};

/**
 * The system-under-test boundary. Instruments depend on this only. An adapter lives outside this
 * type module and may import its own host packages.
 */
export interface SutAdapter {
  readonly name: string;
  runBeat(input: BeatInput): Promise<BeatResult>;
}
