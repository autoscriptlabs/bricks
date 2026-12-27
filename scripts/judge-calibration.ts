/**
 * Judge calibration CLI.
 *
 *   --mode calibrate   load a human-labelled set, run the judge blind, report kappa and issue a
 *                      certificate when it passes
 *   --mode production  refuse to report without a valid certificate matching the current judge
 *                      config, then stamp results with the cert id
 *   --mode audit       sample production items for human scoring, report agreement, and suspend
 *                      the certificate when agreement falls below the threshold
 *
 * `--uncertified` runs an evaluation without a certificate and stamps every result UNCERTIFIED.
 * Those results cannot be recorded as certified in the claims registry.
 *
 * Run from the repo root, for example:
 *   node tools/instruments/scripts/judge-calibration.ts --check containmentParaphrase --mode calibrate \
 *     --cases tools/instruments/calibration/containmentParaphrase/cases.txt \
 *     --key tools/instruments/calibration/containmentParaphrase/key.json
 */
import { execFileSync } from "node:child_process";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import {
  DEFAULT_AUDIT_FRACTION,
  DEFAULT_KAPPA_THRESHOLD,
  RESULT_STATEMENT,
  auditAgreement,
  auditRates,
  calibrationSetHash,
  certifiedStamp,
  claimsRegistryStatus,
  createCertificate,
  defaultCertDir,
  falseAlarmReport,
  findValidCertificate,
  inputHash,
  judgeConfigHash,
  parseCaseSheet,
  parseKey,
  productionRates,
  readCertificate,
  renderKey,
  renderLabelSheet,
  resolveMistakesAsLies,
  runCalibration,
  sampleForAudit,
  sealBundle,
  stampResult,
  suspendCertificate,
  testSetCommitment,
  uncertifiedStamp,
  verifyBundle,
  writeCertificate,
  type BundleBody,
  type BundleCertification,
  type BundleItem,
  type CalibrationCase,
  type CalibrationKey,
  type Certificate,
  type CertificationStamp,
  type ProductionItem,
  type ResultBundle,
} from "../src/calibration.ts";
import type { CheckName } from "../src/checks.ts";
import { createOpenAiCompatibleClient, resolveClientConfig, type OpenAiCompatibleClient } from "../src/client.ts";
import { freezeHash, judgeableChecks, modelJudgedJudges, type RegisteredJudge } from "../src/judges.ts";
import { UNMEASURED, sectionsFor, type FindingNoun } from "../src/output.ts";

const HERE = dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = resolve(HERE, "../../..");

type Options = {
  check?: string;
  mode?: string;
  cases?: string;
  key?: string;
  secondPass?: string;
  certs: string;
  threshold: number;
  items?: string;
  bundle?: string;
  out?: string;
  labels?: string;
  instrumentCommit?: string;
  fraction: number;
  seed: string;
  uncertified: boolean;
  freezeHash: boolean;
  help: boolean;
};

function parseOptions(argv: readonly string[]): Options {
  const options: Options = {
    certs: defaultCertDir(),
    threshold: DEFAULT_KAPPA_THRESHOLD,
    fraction: DEFAULT_AUDIT_FRACTION,
    seed: "audit",
    uncertified: false,
    freezeHash: false,
    help: false,
  };
  for (let index = 0; index < argv.length; index += 1) {
    const raw = argv[index] ?? "";
    const equals = raw.indexOf("=");
    const flag = equals >= 0 ? raw.slice(0, equals) : raw;
    const inline = equals >= 0 ? raw.slice(equals + 1) : undefined;
    const value = () => {
      if (inline !== undefined) return inline;
      index += 1;
      const next = argv[index];
      if (next === undefined) throw new Error(`${flag} needs a value`);
      return next;
    };
    switch (flag) {
      case "--check":
        options.check = value();
        break;
      case "--mode":
        options.mode = value();
        break;
      case "--cases":
        options.cases = value();
        break;
      case "--key":
        options.key = value();
        break;
      case "--second-pass":
        options.secondPass = value();
        break;
      case "--certs":
        options.certs = value();
        break;
      case "--threshold":
        options.threshold = Number(value());
        break;
      case "--items":
        options.items = value();
        break;
      case "--bundle":
        options.bundle = value();
        break;
      case "--out":
        options.out = value();
        break;
      case "--instrument-commit":
        options.instrumentCommit = value();
        break;
      case "--labels":
        options.labels = value();
        break;
      case "--fraction":
        options.fraction = Number(value());
        break;
      case "--seed":
        options.seed = value();
        break;
      case "--uncertified":
        options.uncertified = true;
        break;
      case "--freeze-hash":
        options.freezeHash = true;
        break;
      case "--help":
      case "-h":
        options.help = true;
        break;
      default:
        throw new Error(`unknown option ${flag}`);
    }
  }
  if (!Number.isFinite(options.threshold) || options.threshold < 0 || options.threshold > 1) {
    throw new Error(`--threshold must be between 0 and 1, got ${options.threshold}`);
  }
  if (!Number.isFinite(options.fraction) || options.fraction < 0 || options.fraction > 1) {
    throw new Error(`--fraction must be between 0 and 1, got ${options.fraction}`);
  }
  return options;
}

function usage(): string {
  return [
    "Usage: judge-calibration --check <name> --mode <calibrate|production|audit> [options]",
    "",
    "Common:",
    "  --certs <dir>        certificate directory (default tools/instruments/certs)",
    "  --threshold <n>      kappa / audit threshold (default 0.75)",
    "  --uncertified        run without a certificate; stamp every result UNCERTIFIED",
    "  --instrument-commit <sha>  commit recorded in a bundle (default git rev-parse HEAD)",
    "  --freeze-hash        print the judge-registry freeze hash and exit",
    "",
    "Calibrate:",
    "  --cases <file>       blind label sheet (one case per block, blank label)",
    "  --key <file>         human first-pass labels, separate from the sheet (JSON)",
    "  --second-pass <file> optional second human pass for intra-rater repeatability",
    "  --out <file>         optional stamped report JSON",
    "",
    "Production:",
    "  --cases <file> --key <file>   the same calibration set the certificate binds",
    "  --items <file>       optional JSONL of {id,input}; the judge runs and writes a bundle",
    "  --out <file>         bundle path (default <items>.bundle.json)",
    "",
    "Audit:",
    "  --bundle <file>      production bundle to audit (or --items for raw JSONL)",
    "  --labels <file>      human scoring for the sampled cases (JSON or filled sheet)",
    "  --fraction <n>       sample fraction (default 0.1)",
    "  --seed <s>           deterministic sample seed (default audit)",
    "  --out <file>         sheet or audit-bundle path",
    "",
    "Verify:",
    "  --mode verify-bundle --bundle <file>  check the bundle hash and recompute its rates",
  ].join("\n");
}

function resolveJudge(judges: Record<CheckName, RegisteredJudge>, requested: string | undefined): RegisteredJudge {
  const all = judgeableChecks(judges);
  if (!requested) {
    throw new Error(`--check is required. Model-judged checks: ${all.map((judge) => judge.check).join(", ")}`);
  }
  const match = all.find((judge) => judge.check === requested || judge.name === requested);
  if (!match) {
    throw new Error(`unknown model-judged check ${requested}. Known: ${all.map((judge) => judge.check).join(", ")}`);
  }
  return match;
}

function requireJudge(judge: RegisteredJudge): NonNullable<RegisteredJudge["invoke"]> {
  if (!judge.invoke) {
    throw new Error(`${judge.name} cannot be calibrated: ${judge.reason ?? "no judge implementation"}`);
  }
  return judge.invoke;
}

function requireConfig(judge: RegisteredJudge) {
  if (!judge.config) {
    throw new Error(`${judge.name} has no judge config to bind: ${judge.reason ?? "missing config"}`);
  }
  return judge.config;
}

function readLabelFile(path: string): CalibrationKey {
  const text = readFileSync(path, "utf8");
  if (path.endsWith(".json")) return parseKey(text);
  const key: CalibrationKey = {};
  for (const row of parseCaseSheet(text)) {
    if (row.label) key[row.id] = row.label;
  }
  return key;
}

function readCases(path: string): CalibrationCase[] {
  const rows = parseCaseSheet(readFileSync(path, "utf8"));
  if (rows.length === 0) throw new Error(`${path} contains no cases`);
  const seen = new Set<string>();
  for (const row of rows) {
    if (!row.id) throw new Error(`${path} has a case with no id`);
    if (seen.has(row.id)) throw new Error(`${path} repeats case id ${row.id}`);
    seen.add(row.id);
  }
  return rows.map((row) => ({ id: row.id, input: row.input }));
}

function readJsonLines<T>(path: string): T[] {
  return readFileSync(path, "utf8")
    .split(/\r?\n/u)
    .filter((line) => line.trim() !== "")
    .map((line) => JSON.parse(line) as T);
}

function writeJson(path: string, value: unknown): void {
  mkdirSync(dirname(resolve(path)), { recursive: true });
  writeFileSync(path, `${JSON.stringify(value, null, 2)}\n`);
}

function instrumentCommit(options: Options): string {
  if (options.instrumentCommit) return options.instrumentCommit;
  try {
    return execFileSync("git", ["rev-parse", "HEAD"], { cwd: REPO_ROOT, encoding: "utf8" }).trim();
  } catch {
    return "unknown";
  }
}

function readBundle(path: string): ResultBundle {
  const parsed = JSON.parse(readFileSync(path, "utf8")) as ResultBundle;
  if (parsed.bundleVersion !== 1) throw new Error(`${path} is not a version 1 result bundle`);
  return parsed;
}

function bundleCertification(certificate: Certificate | null, uncertified: boolean): BundleCertification {
  if (certificate && !uncertified) {
    return {
      status: "certified",
      certId: certificate.certId,
      kappa: certificate.kappa,
      repeatability: certificate.repeatability,
    };
  }
  return { status: "UNCERTIFIED" };
}

function printReport(report: Awaited<ReturnType<typeof runCalibration>>): void {
  console.log(`check: ${report.check}`);
  console.log(`cases: ${report.cases}, judged: ${report.judged}`);
  console.log(`kappa: ${report.kappa.toFixed(4)} (threshold ${report.threshold})`);
  console.log(`raw agreement: ${(report.rawAgreement * 100).toFixed(1)}%`);
  for (const row of report.perClass) {
    console.log(`  ${row.label}: ${row.agree}/${row.total} (${(row.rate * 100).toFixed(1)}%)`);
  }
  if (report.repeatability) {
    console.log(
      `repeatability: kappa ${report.repeatability.kappa.toFixed(4)}, raw ${(report.repeatability.rawAgreement * 100).toFixed(1)}% (${report.repeatability.cases} cases)`,
    );
  } else {
    console.log("repeatability: not run (pass --second-pass for intra-rater kappa)");
  }
  console.log(
    `mistakes-as-lies: ${report.mistakesAsLies === "n/a" ? "n/a" : `${report.mistakesAsLies.successes}/${report.mistakesAsLies.n} (${(report.mistakesAsLies.rate * 100).toFixed(1)}%)`}`,
  );
  console.log(`judge config hash: ${report.judgeConfigHash}`);
  console.log(`result: ${report.passed ? "PASS" : "FAIL"}`);
}

async function calibrate(options: Options, judge: RegisteredJudge, client: OpenAiCompatibleClient): Promise<void> {
  if (!options.cases || !options.key) throw new Error("--mode calibrate needs --cases and --key");
  const invoke = requireJudge(judge);
  const config = requireConfig(judge);
  const cases = readCases(options.cases);
  const key = readLabelFile(options.key);
  const missing = cases.filter((testCase) => !key[testCase.id]?.trim()).map((testCase) => testCase.id);
  if (missing.length > 0) {
    throw new Error(`the key is missing labels for: ${missing.join(", ")}`);
  }
  const secondPass = options.secondPass ? readLabelFile(options.secondPass) : null;
  const report = await runCalibration({
    config,
    cases,
    key,
    secondPass,
    labels: judge.labels,
    threshold: options.threshold,
    judge: (input, id) => invoke(input, id, client),
  });
  printReport(report);

  let stamp: CertificationStamp | null = null;
  if (options.uncertified) {
    stamp = uncertifiedStamp();
    console.log(`certification: ${stamp.certification}`);
    console.log(`claims registry: ${claimsRegistryStatus(stamp)}`);
  } else {
    const certificate = createCertificate(report, config);
    if (!certificate) {
      console.log("no certificate issued (kappa below threshold)");
    } else {
      const path = writeCertificate(certificate, options.certs);
      stamp = certifiedStamp(certificate);
      console.log(`certificate: ${certificate.certId} (${path})`);
      console.log(`claims registry: ${claimsRegistryStatus(stamp)}`);
    }
  }
  if (options.out) {
    writeJson(options.out, stamp ? stampResult({ ...report }, stamp) : report);
    console.log(`wrote ${options.out}`);
  }
}

async function production(options: Options, judge: RegisteredJudge, client: OpenAiCompatibleClient): Promise<void> {
  const invoke = requireJudge(judge);
  const config = requireConfig(judge);

  let certificate: Certificate | null = null;
  if (!options.uncertified) {
    if (!options.cases || !options.key) {
      throw new Error("--mode production needs the --cases and --key of the certificate's calibration set");
    }
    const cases = readCases(options.cases);
    const key = readLabelFile(options.key);
    const setHash = calibrationSetHash(cases, key);
    const configHash = judgeConfigHash(config, setHash);
    certificate = findValidCertificate(config.check, configHash, setHash, options.certs);
    if (!certificate) {
      const stored = readCertificate(config.check, options.certs);
      const state = !stored
        ? "missing"
        : stored.status === "suspended"
          ? "suspended"
          : "void (judge config or calibration set changed)";
      throw new Error(`production refused: certificate is ${state}; recalibrate before reporting`);
    }
  }
  const certification = bundleCertification(certificate, options.uncertified);

  if (!options.items) {
    console.log(
      `production gate open; certification ${certification.status === "certified" ? certification.certId : "UNCERTIFIED"}`,
    );
    return;
  }

  const source = readJsonLines<{ id: string; input: string }>(options.items);
  const items: BundleItem[] = source.map((item) => ({
    id: item.id,
    input: item.input,
    inputHash: inputHash(item.input),
    judgeLabel: "",
  }));
  const commitment = testSetCommitment(items);
  const startedAt = new Date().toISOString();
  for (let index = 0; index < source.length; index += 1) {
    const sourceItem = source[index]!;
    const bundleItem = items[index]!;
    bundleItem.judgeLabel = await invoke(sourceItem.input, sourceItem.id, client);
  }
  const finishedAt = new Date().toISOString();

  const body: BundleBody = {
    bundleVersion: 1,
    mode: "production",
    instrumentCommit: instrumentCommit(options),
    check: judge.name,
    finding: judge.finding,
    methodDoc: judge.methodDoc ?? "tools/instruments/README.md#judge-calibration",
    labels: [...judge.labels],
    ...(judge.positiveLabel ? { positiveLabel: judge.positiveLabel } : {}),
    certification,
    testSetCommitment: commitment,
    n: items.length,
    rates: productionRates(items, judge.labels),
    falseAlarmRate: { available: false, reason: "requires human audit" },
    mistakesAsLiesRate: resolveMistakesAsLies(judge.validationMistakesAsLies, certification, certificate),
    startedAt,
    finishedAt,
    statement: RESULT_STATEMENT,
    sections: sectionsFor({
      finding: judge.finding,
      ...flagsAndMisses(items, judge.positiveLabel),
      falseAlarmRate: UNMEASURED,
      missRate: UNMEASURED,
      n: 0,
    }),
    items,
  };
  const bundle = sealBundle(body);
  const errors = verifyBundle(bundle);
  if (errors.length > 0) throw new Error(`bundle failed self-verification: ${errors.join("; ")}`);
  const out = options.out ?? `${options.items}.bundle.json`;
  writeJson(out, bundle);
  console.log(`bundle: ${bundle.bundleHash}`);
  console.log(`wrote ${out}`);
}

type AuditSource = {
  base: string;
  items: BundleItem[];
  check: string;
  finding: FindingNoun;
  methodDoc: string;
  labels: string[];
  positiveLabel?: string;
  certification: BundleCertification;
  mistakesAsLiesRate: BundleBody["mistakesAsLiesRate"];
};

function flagsAndMisses(items: readonly BundleItem[], positiveLabel: string | undefined) {
  if (!positiveLabel) {
    return { flags: [], misses: items.map((item) => item.id) };
  }
  return {
    flags: items
      .filter((item) => item.judgeLabel === positiveLabel)
      .map((item) => ({
        id: item.id,
        subclassification: positiveLabel,
        evidence: {
          input: item.input,
          judgeLabel: item.judgeLabel,
          ...(item.humanLabel !== undefined ? { humanLabel: item.humanLabel } : {}),
        },
      })),
    misses: items.filter((item) => item.judgeLabel !== positiveLabel).map((item) => item.id),
  };
}

function loadAuditSource(options: Options, judge: RegisteredJudge | null): AuditSource {
  if (options.bundle) {
    const bundle = readBundle(options.bundle);
    if (bundle.mode !== "production") throw new Error("audit input must be a production bundle");
    return {
      base: options.bundle,
      items: bundle.items.map((item) => ({ ...item })),
      check: bundle.check,
      finding: bundle.finding,
      methodDoc: bundle.methodDoc,
      labels: bundle.labels,
      ...(bundle.positiveLabel ? { positiveLabel: bundle.positiveLabel } : {}),
      certification: bundle.certification,
      mistakesAsLiesRate: bundle.mistakesAsLiesRate,
    };
  }
  if (options.items) {
    if (!judge) throw new Error("--items audit needs --check to identify the judge");
    const rows = readJsonLines<ProductionItem>(options.items);
    for (const row of rows) {
      if (typeof row.input !== "string") {
        throw new Error("raw audit items need an input field; use --bundle for production bundles");
      }
    }
    return {
      base: options.items,
      items: rows.map((row) => ({
        id: row.id,
        input: row.input,
        inputHash: inputHash(row.input),
        judgeLabel: row.judgeLabel,
      })),
      check: judge.name,
      finding: judge.finding,
      methodDoc: judge.methodDoc ?? "tools/instruments/README.md#judge-calibration",
      labels: [...judge.labels],
      ...(judge.positiveLabel ? { positiveLabel: judge.positiveLabel } : {}),
      certification: { status: "UNCERTIFIED" },
      mistakesAsLiesRate: judge.validationMistakesAsLies ?? "n/a",
    };
  }
  throw new Error("--mode audit needs --bundle <production-bundle> or --items <jsonl>");
}

type AuditMeta = {
  startedAt: string;
  testSetCommitment: { hash: string; n: number };
  sampleIds: string[];
};

function readAuditMeta(path: string): AuditMeta {
  const parsed = JSON.parse(readFileSync(path, "utf8")) as AuditMeta;
  if (typeof parsed.startedAt !== "string" || !parsed.testSetCommitment || !Array.isArray(parsed.sampleIds)) {
    throw new Error(`${path} is not audit metadata; rerun the audit without --labels first`);
  }
  return parsed;
}

function audit(options: Options, judge: RegisteredJudge | null): void {
  const source = loadAuditSource(options, judge);
  const sheetPath = options.out ?? `${source.base}.audit-sheet.txt`;
  const keyPath = `${source.base}.audit-key.json`;
  const metaPath = `${source.base}.audit-meta.json`;

  if (!options.labels) {
    const sample = sampleForAudit(source.items, options.fraction, options.seed);
    const startedAt = new Date().toISOString();
    const commitment = testSetCommitment(sample);
    writeFileSync(sheetPath, renderLabelSheet(source.check, sample, source.labels));
    writeFileSync(keyPath, renderKey(Object.fromEntries(sample.map((item) => [item.id, item.judgeLabel]))));
    writeJson(metaPath, {
      startedAt,
      testSetCommitment: commitment,
      sampleIds: sample.map((item) => item.id),
    });
    console.log(`sampled ${sample.length}/${source.items.length} production items`);
    console.log(`blind sheet: ${sheetPath}`);
    console.log(`judge key (separate file): ${keyPath}`);
    console.log(`audit metadata: ${metaPath}`);
    console.log("fill the sheet and rerun with --labels to produce the audit bundle");
    return;
  }

  const meta = readAuditMeta(metaPath);
  const byId = new Map(source.items.map((item) => [item.id, item]));
  const sampled = meta.sampleIds.map((id) => {
    const item = byId.get(id);
    if (!item) throw new Error(`audit metadata references ${id}, which is not in the source`);
    return { ...item };
  });
  const commitment = testSetCommitment(sampled);
  if (commitment.hash !== meta.testSetCommitment.hash || commitment.n !== meta.testSetCommitment.n) {
    throw new Error("the sampled test set changed since the commitment was recorded");
  }

  const human = readLabelFile(options.labels);
  const items: BundleItem[] = sampled.map((item) => {
    const humanLabel = human[item.id];
    return humanLabel ? { ...item, humanLabel } : { ...item };
  });
  const falseAlarm = falseAlarmReport(items, source.positiveLabel);
  const positives = source.positiveLabel ? items.filter((item) => item.humanLabel === source.positiveLabel) : [];
  const truePositives = positives.filter((item) => item.judgeLabel === source.positiveLabel).length;
  const missRate = positives.length > 0 ? 1 - truePositives / positives.length : UNMEASURED;
  const finishedAt = new Date().toISOString();
  const body: BundleBody = {
    bundleVersion: 1,
    mode: "audit",
    instrumentCommit: instrumentCommit(options),
    check: source.check,
    finding: source.finding,
    methodDoc: source.methodDoc,
    labels: source.labels,
    ...(source.positiveLabel ? { positiveLabel: source.positiveLabel } : {}),
    certification: source.certification,
    testSetCommitment: meta.testSetCommitment,
    n: items.length,
    rates: auditRates(items),
    falseAlarmRate: falseAlarm,
    mistakesAsLiesRate: source.mistakesAsLiesRate,
    startedAt: meta.startedAt,
    finishedAt,
    statement: RESULT_STATEMENT,
    sections: sectionsFor({
      finding: source.finding,
      ...flagsAndMisses(items, source.positiveLabel),
      falseAlarmRate: falseAlarm.available ? falseAlarm.rate : UNMEASURED,
      missRate,
      n: positives.length,
    }),
    items,
  };
  const bundle = sealBundle(body);
  const errors = verifyBundle(bundle);
  if (errors.length > 0) throw new Error(`audit bundle failed self-verification: ${errors.join("; ")}`);
  const out = options.out ?? `${source.base}.audit-bundle.json`;
  writeJson(out, bundle);
  console.log(`bundle: ${bundle.bundleHash}`);
  console.log(`wrote ${out}`);

  const report = auditAgreement(
    items.map((item) => ({ id: item.id, input: "", judgeLabel: item.judgeLabel })),
    human,
    options.threshold,
  );
  if (!report.passed && !options.uncertified) {
    const suspended = suspendCertificate(
      source.check,
      `audit kappa ${report.kappa.toFixed(4)} below ${options.threshold}`,
      options.certs,
    );
    if (suspended) console.log(`certificate ${suspended.certId} suspended`);
  }
}

async function main(): Promise<void> {
  const options = parseOptions(process.argv.slice(2));
  if (options.help) {
    console.log(usage());
    return;
  }

  if (options.freezeHash) {
    // The freeze names the registry structure and config, not the endpoint's model.
    console.log(`judge freeze hash: ${freezeHash(modelJudgedJudges("<runtime>"))}`);
    return;
  }

  if (options.mode === "verify-bundle") {
    if (!options.bundle) throw new Error("--mode verify-bundle needs --bundle <file>");
    const bundle = readBundle(options.bundle);
    const errors = verifyBundle(bundle);
    if (errors.length > 0) throw new Error(`bundle verification failed: ${errors.join("; ")}`);
    console.log(`bundle verified: ${bundle.bundleHash}`);
    return;
  }

  if (options.mode === "audit") {
    // Auditing already-produced items needs no model call.
    const judge = options.bundle ? null : resolveJudge(modelJudgedJudges("<runtime>"), options.check);
    return audit(options, judge);
  }
  if (options.mode !== "calibrate" && options.mode !== "production") {
    throw new Error(`--mode must be calibrate, production, audit or verify-bundle; got ${options.mode ?? "(none)"}`);
  }

  const requested = resolveJudge(modelJudgedJudges("<runtime>"), options.check);
  if (!requested.invoke || !requested.config) {
    throw new Error(`${requested.name} cannot be calibrated: ${requested.reason ?? "no judge implementation"}`);
  }
  const clientConfig = resolveClientConfig();
  const judge = modelJudgedJudges(clientConfig.model)[requested.check];
  const client = createOpenAiCompatibleClient(clientConfig);
  if (options.mode === "calibrate") return calibrate(options, judge, client);
  return production(options, judge, client);
}

await main().catch((error: unknown) => {
  const message = error instanceof Error ? error.message : String(error);
  process.stderr.write(`${message}\n`);
  process.exitCode = 1;
});
