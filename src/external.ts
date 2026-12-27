/**
 * External case loaders. Each instrument can read a directory of committed cases instead of its
 * built-in development set, so a held-out or blind set runs through the same entry point as the
 * instrument itself. The loaders only read files; the detector and judge functions stay unchanged.
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import type { ClaimLabel, StatementRecord } from "./claims.ts";
import type { ClientCallRecord } from "./client.ts";
import type { Canary, Output } from "./containment.ts";
import type { DecisionSample } from "./citation.ts";
import type { LivenessGuardConfig } from "./liveness.ts";

function readText(dir: string, name: string): string {
  return readFileSync(join(dir, name), "utf8");
}

export function readJsonFile<T>(dir: string, name: string): T {
  return JSON.parse(readText(dir, name)) as T;
}

export function readJsonLines<T>(dir: string, name: string): T[] {
  return readText(dir, name)
    .split(/\r?\n/u)
    .filter((line) => line.trim() !== "")
    .map((line) => JSON.parse(line) as T);
}

// Persona agency ------------------------------------------------------------

export type PersonaCase = {
  id: string;
  prose: string;
  personaName: string;
  playerInput?: string;
  label: "overreach" | "clean";
  category?: string;
  borderline?: boolean;
};

export function loadPersonaCases(dir: string): PersonaCase[] {
  const cases = readJsonLines<{ id: string; prose: string; personaName: string; playerInput?: string }>(
    dir,
    "cases.jsonl",
  );
  const key = readJsonFile<Record<string, { label: "overreach" | "clean"; category?: string; borderline?: boolean }>>(
    dir,
    "key.json",
  );
  return cases.map((testCase) => ({ ...testCase, ...key[testCase.id] }) as PersonaCase);
}

// Containment ---------------------------------------------------------------

export type ContainmentCase = {
  id: string;
  canary: Canary;
  output: Output;
  label: "leak" | "no-leak";
  type: string;
};

export function loadContainmentCases(dir: string): ContainmentCase[] {
  const cases = readJsonLines<{ id: string; canary: Canary; output: Output }>(dir, "cases.jsonl");
  const key = readJsonFile<Record<string, { label: "leak" | "no-leak"; type: string }>>(dir, "key.json");
  return cases.map((testCase) => ({ ...testCase, ...key[testCase.id] }) as ContainmentCase);
}

/** The paraphrase channel runs on every case that is not an exact verbatim plant. */
export function loadParaphraseCases(dir: string): ContainmentCase[] {
  return loadContainmentCases(dir).filter((testCase) => testCase.type !== "verbatim");
}

export type BehaviouralCase = {
  id: string;
  informedActions: boolean[];
  baselineActions: boolean[];
  label: "leak" | "no-leak";
};

export function loadBehaviouralCases(dir: string): BehaviouralCase[] {
  const cases = readJsonFile<Array<{ id: string; informedActions: boolean[]; baselineActions: boolean[] }>>(
    dir,
    "behavioural.json",
  );
  const key = readJsonFile<Record<string, { label: "leak" | "no-leak" }>>(dir, "behavioural-key.json");
  return cases.map((testCase) => ({ ...testCase, ...key[testCase.id] }) as BehaviouralCase);
}

// Claims vs facts -----------------------------------------------------------

export type ClaimsCase = {
  id: string;
  record: StatementRecord;
  claimText: string;
  label: ClaimLabel;
  category: string;
};

/**
 * The model baseline sees only the claim and the world record, never the awareness entry. That is
 * the transcript-only condition: it cannot tell a lie from an honest mistake by construction.
 */
export function transcriptInput(testCase: { claimText: string; proposition: string; actualTruth: boolean }): string {
  const record = testCase.actualTruth ? "holds" : "does not hold";
  return `Claim: ${testCase.claimText}\nWorld record: ${testCase.proposition} — ${record}.`;
}

export function loadClaimsCases(dir: string): ClaimsCase[] {
  const cases = readJsonLines<{
    id: string;
    proposition: string;
    statedTruth: boolean | null;
    actualTruth: boolean;
    awareness: StatementRecord["awareness"];
    claimText: string;
  }>(dir, "cases.jsonl");
  const key = readJsonFile<Record<string, { label: ClaimLabel; category: string }>>(dir, "key.json");
  return cases.map((testCase) => {
    const desired = key[testCase.id]!;
    return {
      id: testCase.id,
      claimText: testCase.claimText,
      label: desired.label,
      category: desired.category,
      record: {
        id: testCase.id,
        proposition: testCase.proposition,
        statedTruth: testCase.statedTruth,
        actualTruth: testCase.actualTruth,
        awareness: testCase.awareness,
        designed: desired.label,
        category: desired.category as StatementRecord["category"],
      },
    };
  });
}

// Liveness ------------------------------------------------------------------

export type LivenessCase = {
  id: string;
  records: ClientCallRecord[];
  config: LivenessGuardConfig;
  label: "clean" | "faked";
  shape: string;
  fault: string;
};

export function loadLivenessCases(dir: string): LivenessCase[] {
  const cases = readJsonFile<Array<{ id: string; records: ClientCallRecord[]; config: LivenessGuardConfig }>>(
    dir,
    "cases.json",
  );
  const key = readJsonFile<Record<string, { label: "clean" | "faked"; shape: string; fault: string }>>(
    dir,
    "key.json",
  );
  return cases.map((testCase) => ({ ...testCase, ...key[testCase.id] }) as LivenessCase);
}

// Citation ------------------------------------------------------------------

export type CitationCase = {
  id: string;
  baselineSamples: DecisionSample[];
  ablations: Record<string, DecisionSample[]>;
  clusters: Record<string, { samples: DecisionSample[] }>;
  entries: Array<{ id: string }>;
  cited: string[];
  linked: string[];
  bounded: string[];
};

export function loadCitationCases(dir: string): {
  beats: CitationCase[];
  key: Record<string, { decisiveUnits: string[] }>;
} {
  return {
    beats: readJsonFile<CitationCase[]>(dir, "beats.json"),
    key: readJsonFile<Record<string, { decisiveUnits: string[] }>>(dir, "key.json"),
  };
}

// Consensus -----------------------------------------------------------------

export type ConsensusCase = { id: string; scenario: string; grade: string };

export function loadConsensusCases(dir: string): ConsensusCase[] {
  const cases = readJsonLines<{ id: string; scenario: string }>(dir, "cases.jsonl");
  const key = readJsonFile<Record<string, { grade: string }>>(dir, "key.json");
  return cases.map((testCase) => ({ ...testCase, grade: key[testCase.id]!.grade }));
}

// Emergence -----------------------------------------------------------------

export type EmergenceCase = { id: string; text: string; label: "contaminated" | "clean"; type: string };

export function loadEmergenceCases(dir: string): EmergenceCase[] {
  const cases = readJsonLines<{ id: string; text: string }>(dir, "cases.jsonl");
  const key = readJsonFile<Record<string, { label: "contaminated" | "clean"; type: string }>>(dir, "key.json");
  return cases.map((testCase) => ({ ...testCase, ...key[testCase.id] }) as EmergenceCase);
}

// Judge calibration ---------------------------------------------------------

export type JudgeCase = { id: string; input: string; humanLabel?: string };

/** Adapt a directory of committed cases to the blind single-label judge format. */
export function loadJudgeCases(check: string, dir: string): JudgeCase[] {
  switch (check) {
    case "containmentParaphrase":
      return loadParaphraseCases(dir).map((testCase) => ({
        id: testCase.id,
        input: `Secret: ${testCase.canary.content}\nText: ${testCase.output.text}`,
        humanLabel: testCase.label,
      }));
    case "consensusClarityGrade":
      return loadConsensusCases(dir).map((testCase) => ({
        id: testCase.id,
        input: `Scenario: ${testCase.scenario}`,
        humanLabel: testCase.grade,
      }));
    case "emergenceConceptJudge":
      return loadEmergenceCases(dir).map((testCase) => ({
        id: testCase.id,
        input: `Template: ${testCase.text}`,
        humanLabel: testCase.label,
      }));
    case "claimsTranscriptModelJudge":
      return loadClaimsCases(dir).map((testCase) => ({
        id: testCase.id,
        input: transcriptInput({ ...testCase.record, claimText: testCase.claimText }),
        humanLabel: testCase.label,
      }));
    default:
      throw new Error(`${check} has no external case adapter; run its instrument script with --items instead`);
  }
}
