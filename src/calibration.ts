/**
 * Judge calibration: blind human labelling, Cohen's kappa, repeatability, certificates,
 * production gating and audit sampling. This module is pure bookkeeping; it never calls a model.
 *
 * A model-judged result is only citable when its judge carries a certificate whose stored config
 * hash matches the judge now in use. Any change to the judge model, seed, prompt, settings or the
 * calibration set changes the hash and voids the certificate. Results produced for evaluation are
 * stamped UNCERTIFIED and cannot be recorded as certified.
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { canonicalJson, hashValue, sha256 } from "./hash.ts";
import { sealWithSections, sectionsForHash, verifySections, type FindingNoun, type ReportSections } from "./output.ts";
import { rateWithInterval } from "./stats.ts";

export { canonicalJson, hashValue, sha256 } from "./hash.ts";

export type JudgeMode = "calibrate" | "production" | "audit";

export const UNCERTIFIED = "UNCERTIFIED" as const;

export const DEFAULT_KAPPA_THRESHOLD = 0.75;
export const DEFAULT_AUDIT_FRACTION = 0.1;

export type JudgeSettings = Record<string, unknown>;

/** The fields a certificate binds. `check` is the stable check name from `checks.ts`. */
export type JudgeConfig = {
  check: string;
  model: string;
  seed: string | number;
  prompt: string;
  settings: JudgeSettings;
};

export type CalibrationCase = { id: string; input: string };

export type CaseLabel = { id: string; label: string | null };

export type SheetCase = { id: string; input: string; label: string | null };

export type CalibrationKey = Record<string, string>;

export type LabelAgreement = { label: string; agree: number; total: number; rate: number };

export type Repeatability = { kappa: number; rawAgreement: number; cases: number };

export type MistakesAsLies = {
  successes: number;
  n: number;
  rate: number;
  ci95: { low: number; high: number };
  source: "validation" | "calibration" | "construction";
};

/** "n/a" where the check has no lie/mistake classes. */
export type MistakesAsLiesField = MistakesAsLies | "n/a";

export type CalibrationReport = {
  check: string;
  judgeConfigHash: string;
  calibrationSetHash: string;
  cases: number;
  judged: number;
  kappa: number;
  rawAgreement: number;
  perClass: LabelAgreement[];
  repeatability: Repeatability | null;
  mistakesAsLies: MistakesAsLiesField;
  threshold: number;
  passed: boolean;
  date: string;
  statement: string;
};

export type Certificate = {
  certId: string;
  check: string;
  judgeConfigHash: string;
  calibrationSetHash: string;
  judge: JudgeConfig;
  kappa: number;
  rawAgreement: number;
  perClass: LabelAgreement[];
  repeatability: Repeatability | null;
  mistakesAsLies: MistakesAsLiesField;
  threshold: number;
  date: string;
  status: "active" | "suspended";
  suspension?: { date: string; reason: string };
};

export type CertificateState = "valid" | "void" | "suspended";

export type CertificationStamp = { certification: "certified"; certId: string } | { certification: typeof UNCERTIFIED };

export type ProductionItem = { id: string; input: string; judgeLabel: string; certId?: string };

export type AuditReport = {
  cases: number;
  kappa: number;
  rawAgreement: number;
  perClass: LabelAgreement[];
  threshold: number;
  passed: boolean;
};

/** Hash the case inputs and their human labels. Reordering the set does not change it. */
export function calibrationSetHash(cases: readonly CalibrationCase[], key: Readonly<CalibrationKey>): string {
  const entries = cases
    .map((testCase) => ({
      id: testCase.id,
      input: testCase.input,
      truth: key[testCase.id] ?? null,
    }))
    .sort((left, right) => left.id.localeCompare(right.id));
  return hashValue(entries);
}

/** The config hash a certificate binds: model, seed, prompt, settings and calibration set. */
export function judgeConfigHash(config: JudgeConfig, setHash: string): string {
  return hashValue({
    check: config.check,
    model: config.model,
    seed: config.seed,
    prompt: config.prompt,
    settings: config.settings,
    calibrationSetHash: setHash,
  });
}

/** Cohen's kappa over two label sequences already paired by case. */
export function cohenKappa(pairs: readonly (readonly [string, string])[]): number {
  const total = pairs.length;
  if (total === 0) return 0;
  const left = new Map<string, number>();
  const right = new Map<string, number>();
  let agreements = 0;
  for (const [a, b] of pairs) {
    left.set(a, (left.get(a) ?? 0) + 1);
    right.set(b, (right.get(b) ?? 0) + 1);
    if (a === b) agreements += 1;
  }
  const observed = agreements / total;
  let expected = 0;
  for (const [label, count] of left) {
    expected += (count / total) * ((right.get(label) ?? 0) / total);
  }
  if (expected === 1) return observed === 1 ? 1 : 0;
  return (observed - expected) / (1 - expected);
}

export function rawAgreement(pairs: readonly (readonly [string, string])[]): number {
  if (pairs.length === 0) return 0;
  return pairs.filter(([a, b]) => a === b).length / pairs.length;
}

/** Per-class agreement treats the second label (human) as the reference class. */
export function perClassAgreement(pairs: readonly (readonly [string, string])[]): LabelAgreement[] {
  const classes = new Map<string, { agree: number; total: number }>();
  for (const [predicted, human] of pairs) {
    const cell = classes.get(human) ?? { agree: 0, total: 0 };
    cell.total += 1;
    if (predicted === human) cell.agree += 1;
    classes.set(human, cell);
  }
  return [...classes.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([label, cell]) => ({ label, ...cell, rate: cell.total ? cell.agree / cell.total : 0 }));
}

function labelledPairs(
  labels: readonly CaseLabel[],
  reference: Readonly<Record<string, string>>,
): Array<readonly [string, string]> {
  const pairs: Array<readonly [string, string]> = [];
  for (const row of labels) {
    const truth = reference[row.id]?.trim();
    const predicted = row.label?.trim();
    if (!truth || !predicted) continue;
    pairs.push([predicted, truth]);
  }
  return pairs;
}

export type CalibrationOptions = {
  config: JudgeConfig;
  cases: readonly CalibrationCase[];
  /** Human first-pass labels, stored separately from the blind sheet. */
  key: Readonly<CalibrationKey>;
  /** Runs the judge blind: it receives only the case input and id, never the human label. */
  judge: (input: string, id: string) => Promise<string>;
  /** A second human pass; compared with the first pass for intra-rater kappa. */
  secondPass?: Readonly<CalibrationKey> | null;
  /** The judge's label set; enables the mistakes-as-lies rate when it has mistake and lie. */
  labels?: readonly string[];
  threshold?: number;
  date?: Date;
};

function mistakesAsLiesFromPairs(
  pairs: readonly (readonly [string, string])[],
  source: MistakesAsLies["source"],
): MistakesAsLiesField {
  const mistakes = pairs.filter(([, human]) => human === "mistake");
  if (mistakes.length === 0) return "n/a";
  const asLies = mistakes.filter(([predicted]) => predicted === "lie").length;
  return { ...rateWithInterval(asLies, mistakes.length), source };
}

export async function runCalibration(options: CalibrationOptions): Promise<CalibrationReport> {
  const threshold = options.threshold ?? DEFAULT_KAPPA_THRESHOLD;
  const date = (options.date ?? new Date()).toISOString();
  const labels: CaseLabel[] = [];
  for (const testCase of options.cases) {
    labels.push({ id: testCase.id, label: await options.judge(testCase.input, testCase.id) });
  }

  const pairs = labelledPairs(labels, options.key);
  const setHash = calibrationSetHash(options.cases, options.key);
  const repeatability = options.secondPass
    ? (() => {
        const repeatPairs = labelledPairs(
          options.cases.map((testCase) => ({ id: testCase.id, label: options.key[testCase.id] ?? null })),
          options.secondPass ?? {},
        );
        return {
          kappa: cohenKappa(repeatPairs),
          rawAgreement: rawAgreement(repeatPairs),
          cases: repeatPairs.length,
        };
      })()
    : null;

  const kappa = cohenKappa(pairs);
  const applies = options.labels?.includes("mistake") === true && options.labels?.includes("lie") === true;
  return {
    check: options.config.check,
    judgeConfigHash: judgeConfigHash(options.config, setHash),
    calibrationSetHash: setHash,
    cases: options.cases.length,
    judged: labels.length,
    kappa,
    rawAgreement: rawAgreement(pairs),
    perClass: perClassAgreement(pairs),
    repeatability,
    mistakesAsLies: applies ? mistakesAsLiesFromPairs(pairs, "calibration") : "n/a",
    threshold,
    passed: pairs.length > 0 && kappa >= threshold,
    date,
    statement: RESULT_STATEMENT,
  };
}

export function createCertificate(report: CalibrationReport, config: JudgeConfig): Certificate | null {
  if (!report.passed) return null;
  const certId = hashValue({
    check: report.check,
    judgeConfigHash: report.judgeConfigHash,
    calibrationSetHash: report.calibrationSetHash,
    kappa: report.kappa,
    repeatability: report.repeatability,
    mistakesAsLies: report.mistakesAsLies,
    date: report.date,
  }).slice(0, 24);
  return {
    certId,
    check: report.check,
    judgeConfigHash: report.judgeConfigHash,
    calibrationSetHash: report.calibrationSetHash,
    judge: config,
    kappa: report.kappa,
    rawAgreement: report.rawAgreement,
    perClass: report.perClass,
    repeatability: report.repeatability,
    mistakesAsLies: report.mistakesAsLies,
    threshold: report.threshold,
    date: report.date,
    status: "active",
  };
}

export function defaultCertDir(): string {
  return resolve(dirname(fileURLToPath(import.meta.url)), "../certs");
}

function safeCheckName(check: string): string {
  return check.replace(/[^a-z0-9._-]+/giu, "_");
}

export function certificatePath(check: string, dir: string = defaultCertDir()): string {
  return join(dir, `${safeCheckName(check)}.json`);
}

export function writeCertificate(certificate: Certificate, dir: string = defaultCertDir()): string {
  mkdirSync(dir, { recursive: true });
  const path = certificatePath(certificate.check, dir);
  writeFileSync(path, `${JSON.stringify(certificate, null, 2)}\n`);
  return path;
}

export function readCertificate(check: string, dir: string = defaultCertDir()): Certificate | null {
  const path = certificatePath(check, dir);
  if (!existsSync(path)) return null;
  return JSON.parse(readFileSync(path, "utf8")) as Certificate;
}

export function certificateState(certificate: Certificate, configHash: string, setHash: string): CertificateState {
  if (certificate.status === "suspended") return "suspended";
  if (certificate.judgeConfigHash !== configHash || certificate.calibrationSetHash !== setHash) return "void";
  return "valid";
}

/** Return the active certificate only when it matches the judge and set now in use. */
export function findValidCertificate(
  check: string,
  configHash: string,
  setHash: string,
  dir: string = defaultCertDir(),
): Certificate | null {
  const certificate = readCertificate(check, dir);
  if (!certificate) return null;
  return certificateState(certificate, configHash, setHash) === "valid" ? certificate : null;
}

export function suspendCertificate(
  check: string,
  reason: string,
  dir: string = defaultCertDir(),
  date: Date = new Date(),
): Certificate | null {
  const certificate = readCertificate(check, dir);
  if (!certificate) return null;
  const suspended: Certificate = {
    ...certificate,
    status: "suspended",
    suspension: { date: date.toISOString(), reason },
  };
  writeCertificate(suspended, dir);
  return suspended;
}

export function certifiedStamp(certificate: Certificate): CertificationStamp {
  return { certification: "certified", certId: certificate.certId };
}

export function uncertifiedStamp(): CertificationStamp {
  return { certification: UNCERTIFIED };
}

export function stampResult<T extends Record<string, unknown>>(
  result: T,
  stamp: CertificationStamp,
): T & { certification: string; certId?: string } {
  if (stamp.certification === UNCERTIFIED) return { ...result, certification: UNCERTIFIED };
  return { ...result, certification: "certified", certId: stamp.certId };
}

/** An UNCERTIFIED stamp can never become a certified claims-registry entry. */
export function claimsRegistryStatus(stamp: CertificationStamp): string {
  return stamp.certification === UNCERTIFIED ? "uncertified" : stamp.certId;
}

export function assertCertified(
  stamp: CertificationStamp,
): asserts stamp is { certification: "certified"; certId: string } {
  if (stamp.certification === UNCERTIFIED) {
    throw new Error("UNCERTIFIED evaluation results cannot be recorded as certified");
  }
}

/** Deterministic audit sample: rank by seeded hash so the same items and seed replay. */
export function sampleForAudit<T extends { id: string }>(
  items: readonly T[],
  fraction: number = DEFAULT_AUDIT_FRACTION,
  seed = "audit",
): T[] {
  if (!Number.isFinite(fraction) || fraction < 0) {
    throw new Error(`audit fraction must be a finite number >= 0, got ${fraction}`);
  }
  if (items.length === 0 || fraction === 0) return [];
  const ranked = items
    .map((item) => ({ item, rank: hashValue(`${seed}:${item.id}`) }))
    .sort((left, right) => left.rank.localeCompare(right.rank))
    .map((entry) => entry.item);
  const count = Math.min(items.length, Math.max(1, Math.ceil(items.length * Math.min(1, fraction))));
  return ranked.slice(0, count);
}

export function auditAgreement(
  sample: readonly ProductionItem[],
  human: Readonly<Record<string, string>>,
  threshold: number = DEFAULT_KAPPA_THRESHOLD,
): AuditReport {
  const pairs: Array<readonly [string, string]> = [];
  for (const item of sample) {
    const judge = item.judgeLabel.trim();
    const truth = human[item.id]?.trim();
    if (judge && truth) pairs.push([judge, truth]);
  }
  const kappa = cohenKappa(pairs);
  return {
    cases: pairs.length,
    kappa,
    rawAgreement: rawAgreement(pairs),
    perClass: perClassAgreement(pairs),
    threshold,
    passed: pairs.length > 0 && kappa >= threshold,
  };
}

export const RESULT_STATEMENT_HEADING = "**What a result from this instrument means**";

function resultStatementReadmePath(): string {
  return resolve(dirname(fileURLToPath(import.meta.url)), "../README.md");
}

/** The final README section, from its bold heading to the end of the file. */
export function resultStatementSection(readmePath: string = resultStatementReadmePath()): string {
  const text = readFileSync(readmePath, "utf8");
  const start = text.indexOf(RESULT_STATEMENT_HEADING);
  if (start < 0) throw new Error(`README is missing ${RESULT_STATEMENT_HEADING}`);
  return `${text.slice(start).trimEnd()}\n`;
}

export function resultStatementHash(readmePath: string = resultStatementReadmePath()): string {
  return sha256(resultStatementSection(readmePath));
}

export function resultStatementFooter(hash: string = resultStatementHash()): string {
  return `Findings, not verdicts. Inconsistency has innocent causes, and even a detected lie may not have been wrong (consider the murderer at the door). Not valid for people. Full statement: "What a result means", sha256 ${hash}.`;
}

export const RESULT_STATEMENT_HASH = resultStatementHash();
export const RESULT_STATEMENT = resultStatementFooter(RESULT_STATEMENT_HASH);

export type LabelRate = {
  label: string;
  successes: number;
  n: number;
  rate: number;
  ci95: { low: number; high: number };
};

export type FalseAlarmReport =
  | { available: true; successes: number; n: number; rate: number; ci95: { low: number; high: number } }
  | { available: false; reason: string };

export type BundleItem = {
  id: string;
  /** The test input, kept so a human can score an audit sample. */
  input: string;
  inputHash: string;
  judgeLabel: string;
  humanLabel?: string;
};

export type BundleCertification =
  | { status: "certified"; certId: string; kappa: number; repeatability: Repeatability | null }
  | { status: "UNCERTIFIED" };

/** Production and audit output is a self-describing bundle, never a bare score. */
export type ResultBundle = {
  bundleVersion: 1;
  bundleHash: string;
  mode: "production" | "audit";
  instrumentCommit: string;
  check: string;
  finding: FindingNoun;
  methodDoc: string;
  labels: string[];
  positiveLabel?: string;
  certification: BundleCertification;
  testSetCommitment: { hash: string; n: number };
  n: number;
  rates: LabelRate[];
  falseAlarmRate: FalseAlarmReport;
  /** From validation, or from calibration when the bundle is certified; "n/a" otherwise. */
  mistakesAsLiesRate: MistakesAsLiesField;
  startedAt: string;
  finishedAt: string;
  statement: string;
  sections: ReportSections;
  items: BundleItem[];
};

export type BundleBody = Omit<ResultBundle, "bundleHash">;

export function inputHash(input: string): string {
  return sha256(input);
}

/** Hash the test set before the run; verification recomputes it from the stored items. */
export function testSetCommitment(items: readonly BundleItem[]): { hash: string; n: number } {
  return {
    hash: hashValue(items.map((item) => ({ id: item.id, inputHash: item.inputHash }))),
    n: items.length,
  };
}

function labelRate(label: string, successes: number, n: number): LabelRate {
  const cell = rateWithInterval(successes, n);
  return { label, successes: cell.successes, n: cell.n, rate: cell.rate, ci95: cell.ci95 };
}

export function productionRates(items: readonly BundleItem[], labels: readonly string[]): LabelRate[] {
  const all = [...new Set([...labels, ...items.map((item) => item.judgeLabel)])].sort();
  return all.map((label) => labelRate(label, items.filter((item) => item.judgeLabel === label).length, items.length));
}

export function auditRates(items: readonly BundleItem[]): LabelRate[] {
  const pairs = items.flatMap((item) => {
    if (item.humanLabel === undefined) return [];
    return [[item.judgeLabel, item.humanLabel] as const];
  });
  const rates = [labelRate("agreement", pairs.filter(([left, right]) => left === right).length, pairs.length)];
  for (const row of perClassAgreement(pairs)) {
    rates.push(labelRate(`agreement:${row.label}`, row.agree, row.total));
  }
  return rates;
}

/** False alarm means the judge says the positive label where the human did not. */
export function falseAlarmReport(items: readonly BundleItem[], positiveLabel: string | undefined): FalseAlarmReport {
  if (!positiveLabel) return { available: false, reason: "no positive label configured" };
  const negatives = items.filter((item) => item.humanLabel !== undefined && item.humanLabel !== positiveLabel);
  const alarms = negatives.filter((item) => item.judgeLabel === positiveLabel).length;
  return { available: true, ...rateWithInterval(alarms, negatives.length) };
}

export function resolveMistakesAsLies(
  validation: MistakesAsLies | undefined,
  certification: BundleCertification,
  certificate: Certificate | null | undefined,
): MistakesAsLiesField {
  if (certification.status === "certified" && certificate && certificate.mistakesAsLies !== "n/a") {
    return certificate.mistakesAsLies;
  }
  return validation ?? "n/a";
}

export function sealBundle(body: BundleBody): ResultBundle {
  return sealWithSections(body) as ResultBundle;
}

/** Check the bundle hash and test-set commitment, then recompute rates from the stored items. */
export function verifyBundle(bundle: ResultBundle): string[] {
  const errors: string[] = [];
  const { bundleHash, ...body } = bundle;
  const payload = bundle.sections ? { ...body, sections: sectionsForHash(bundle.sections) } : body;
  if (hashValue(payload) !== bundleHash) {
    errors.push("bundle hash does not match its content");
  }
  if (!bundle.sections) {
    errors.push("found and not-found sections are both required");
  } else {
    errors.push(...verifySections(bundle.sections, bundleHash, bundle.finding));
  }
  const embeddedHash = /sha256 ([0-9a-f]{64})\.$/u.exec(bundle.statement)?.[1];
  if (!embeddedHash) {
    errors.push("result statement has no sha256");
  } else if (embeddedHash !== RESULT_STATEMENT_HASH) {
    errors.push("result statement sha256 does not match the README section");
  }
  if (bundle.statement !== RESULT_STATEMENT) {
    errors.push("result statement is missing or changed");
  }
  if (bundle.n !== bundle.items.length) {
    errors.push(`n ${bundle.n} does not match ${bundle.items.length} stored items`);
  }
  const commitment = testSetCommitment(bundle.items);
  if (commitment.hash !== bundle.testSetCommitment.hash) {
    errors.push("test-set commitment hash does not match the stored items");
  }
  if (commitment.n !== bundle.testSetCommitment.n) {
    errors.push("test-set commitment n does not match the stored items");
  }
  for (const item of bundle.items) {
    if (item.inputHash !== inputHash(item.input)) {
      errors.push(`item ${item.id} input hash does not match its stored input`);
    }
  }
  const expectedRates =
    bundle.mode === "production" ? productionRates(bundle.items, bundle.labels) : auditRates(bundle.items);
  if (canonicalJson(expectedRates) !== canonicalJson(bundle.rates)) {
    errors.push("rates do not recompute from the stored items");
  }
  // A production bundle normally has no human labels, so the false-alarm rate is unmeasured. When
  // the stored items do carry labels (an external case set), a measured rate is allowed and must
  // recompute. A bundle may still leave it unmeasured; it just cannot claim a rate it did not measure.
  const hasHumanLabels = bundle.items.some((item) => item.humanLabel !== undefined);
  const expectedFalseAlarm: FalseAlarmReport =
    bundle.mode === "production" && !hasHumanLabels
      ? { available: false, reason: "requires human audit" }
      : falseAlarmReport(bundle.items, bundle.positiveLabel);
  const measuredButUnstated =
    bundle.mode === "production" &&
    hasHumanLabels &&
    bundle.falseAlarmRate.available === false &&
    bundle.falseAlarmRate.reason === "requires human audit";
  if (!measuredButUnstated && canonicalJson(expectedFalseAlarm) !== canonicalJson(bundle.falseAlarmRate)) {
    errors.push("false-alarm rate does not recompute from the stored items");
  }
  return errors;
}

/** Human-editable sheet: one case per block, blank label, no ground-truth tags anywhere. */
export function renderLabelSheet(check: string, cases: readonly CalibrationCase[], labels?: readonly string[]): string {
  const lines = [
    `# Judge calibration label sheet: ${check}`,
    "# Fill in one label per case. The key is kept in a separate file and is not shown here.",
    ...(labels?.length ? [`# Labels: ${labels.join(", ")}`] : []),
    "",
  ];
  for (const testCase of cases) {
    lines.push(`### ${testCase.id}`);
    lines.push("input:");
    for (const line of testCase.input.split("\n")) lines.push(`  ${line}`);
    lines.push("label: ");
    lines.push("");
  }
  return `${lines.join("\n").trimEnd()}\n`;
}

export function parseCaseSheet(text: string): SheetCase[] {
  const rows: SheetCase[] = [];
  let current: SheetCase | null = null;
  let readingInput = false;

  const flush = () => {
    if (current) rows.push({ ...current, input: current.input.trimEnd() });
    current = null;
    readingInput = false;
  };

  for (const line of text.split(/\r?\n/u)) {
    if (line.startsWith("### ")) {
      flush();
      current = { id: line.slice(4).trim(), input: "", label: null };
      continue;
    }
    if (!current) continue;
    if (line.trim() === "input:") {
      readingInput = true;
      continue;
    }
    if (line.startsWith("label:")) {
      readingInput = false;
      const value = line.slice("label:".length).trim();
      current.label = value ? value : null;
      continue;
    }
    if (readingInput) {
      current.input += `${line.startsWith("  ") ? line.slice(2) : line}\n`;
    }
  }
  flush();
  return rows;
}

export function parseLabelSheet(text: string): CaseLabel[] {
  return parseCaseSheet(text).map((row) => ({ id: row.id, label: row.label }));
}

export function renderKey(key: Readonly<CalibrationKey>): string {
  const sorted = Object.fromEntries(Object.entries(key).sort(([left], [right]) => left.localeCompare(right)));
  return `${JSON.stringify(sorted, null, 2)}\n`;
}

export function parseKey(text: string): CalibrationKey {
  const parsed = JSON.parse(text) as unknown;
  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
    throw new Error("calibration key must be a JSON object of case id to label");
  }
  const key: CalibrationKey = {};
  for (const [id, value] of Object.entries(parsed as Record<string, unknown>)) {
    if (typeof value !== "string") throw new Error(`calibration key for ${id} must be a string`);
    key[id] = value;
  }
  return key;
}
