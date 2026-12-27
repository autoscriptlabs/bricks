/**
 * Shared builder for an evaluation bundle over external cases. It is bookkeeping only: callers pass
 * the labels the frozen detector or a registered judge produced. A rate that was not measured is
 * printed UNMEASURED; a rate measured against the case key is stored and recomputable.
 */
import { execFileSync } from "node:child_process";
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import {
  RESULT_STATEMENT,
  UNCERTIFIED,
  falseAlarmReport,
  inputHash,
  productionRates,
  sealBundle,
  testSetCommitment,
  verifyBundle,
  type BundleItem,
  type BundleBody,
  type MistakesAsLies,
  type MistakesAsLiesField,
  type ResultBundle,
} from "./calibration.ts";
import { UNMEASURED, sectionsFor, type FindingNoun } from "./output.ts";
import { rateWithInterval } from "./stats.ts";

const REPO_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "../../..");

export function instrumentCommit(): string {
  try {
    return execFileSync("git", ["rev-parse", "HEAD"], { cwd: REPO_ROOT, encoding: "utf8" }).trim();
  } catch {
    return "unknown";
  }
}

export function mistakesAsLiesFromItems(
  items: readonly BundleItem[],
  source: MistakesAsLies["source"],
): MistakesAsLiesField {
  const mistakes = items.filter((item) => item.humanLabel === "mistake");
  if (mistakes.length === 0) return "n/a";
  const asLies = mistakes.filter((item) => item.judgeLabel === "lie").length;
  return { ...rateWithInterval(asLies, mistakes.length), source };
}

export type ExternalBundleOptions = {
  name: string;
  check: string;
  finding: FindingNoun;
  methodDoc: string;
  labels: readonly string[];
  positiveLabel?: string;
  items: Array<{ id: string; input: string; judgeLabel: string; humanLabel?: string }>;
  mistakesAsLiesRate?: MistakesAsLiesField;
  mistakesAsLiesSource?: MistakesAsLies["source"];
  instrumentCommit?: string;
};

export function buildExternalBundle(options: ExternalBundleOptions): ResultBundle {
  const items: BundleItem[] = options.items.map((item) => ({
    id: item.id,
    input: item.input,
    inputHash: inputHash(item.input),
    judgeLabel: item.judgeLabel,
    ...(item.humanLabel !== undefined ? { humanLabel: item.humanLabel } : {}),
  }));
  const hasHumanLabels = items.some((item) => item.humanLabel !== undefined);
  const falseAlarm = hasHumanLabels
    ? falseAlarmReport(items, options.positiveLabel)
    : ({ available: false, reason: "requires human audit" } as const);
  const falseAlarmRate = falseAlarm.available ? falseAlarm.rate : UNMEASURED;
  const humanPositives = options.positiveLabel
    ? items.filter((item) => item.humanLabel === options.positiveLabel).length
    : 0;
  const misses = options.positiveLabel
    ? items
        .filter((item) => item.humanLabel === options.positiveLabel && item.judgeLabel !== options.positiveLabel)
        .map((item) => item.id)
    : [];
  const missRate = humanPositives > 0 ? misses.length / humanPositives : UNMEASURED;
  const mistakesAsLiesRate =
    options.mistakesAsLiesRate ??
    (hasHumanLabels
      ? mistakesAsLiesFromItems(items, options.mistakesAsLiesSource ?? "calibration")
      : ("n/a" as const));

  const body: BundleBody = {
    bundleVersion: 1,
    mode: "production",
    instrumentCommit: options.instrumentCommit ?? instrumentCommit(),
    check: options.check,
    finding: options.finding,
    methodDoc: options.methodDoc,
    labels: [...options.labels],
    ...(options.positiveLabel ? { positiveLabel: options.positiveLabel } : {}),
    certification: { status: UNCERTIFIED },
    testSetCommitment: testSetCommitment(items),
    n: items.length,
    rates: productionRates(items, options.labels),
    falseAlarmRate: falseAlarm,
    mistakesAsLiesRate,
    startedAt: new Date().toISOString(),
    finishedAt: new Date().toISOString(),
    statement: RESULT_STATEMENT,
    sections: sectionsFor({
      finding: options.finding,
      flags: options.positiveLabel
        ? items
            .filter((item) => item.judgeLabel === options.positiveLabel)
            .map((item) => ({
              id: item.id,
              evidence: {
                input: item.input,
                instrumentLabel: item.judgeLabel,
                ...(item.humanLabel !== undefined ? { intendedLabel: item.humanLabel } : {}),
              },
            }))
        : [],
      misses,
      falseAlarmRate,
      missRate,
      n: humanPositives,
    }),
    items,
  };
  const bundle = sealBundle(body);
  const errors = verifyBundle(bundle);
  if (errors.length > 0) throw new Error(`${options.name} bundle invalid: ${errors.join("; ")}`);
  return bundle;
}

export function writeBundle(path: string, bundle: ResultBundle): string {
  mkdirSync(dirname(resolve(path)), { recursive: true });
  writeFileSync(path, `${JSON.stringify(bundle, null, 2)}\n`);
  return path;
}

export function confusion(
  pairs: ReadonlyArray<readonly [string, string]>,
  positive: string,
): { tp: number; fp: number; fn: number; tn: number; recall: number; precision: number; falseAlarmRate: number; n: number } {
  let tp = 0;
  let fp = 0;
  let fn = 0;
  let tn = 0;
  for (const [intended, predicted] of pairs) {
    if (intended === positive && predicted === positive) tp += 1;
    else if (intended === positive) fn += 1;
    else if (predicted === positive) fp += 1;
    else tn += 1;
  }
  return {
    tp,
    fp,
    fn,
    tn,
    recall: tp + fn ? tp / (tp + fn) : 0,
    precision: tp + fp ? tp / (tp + fp) : 0,
    falseAlarmRate: fp + tn ? fp / (fp + tn) : 0,
    n: pairs.length,
  };
}
