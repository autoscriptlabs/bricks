import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import {
  RESULT_STATEMENT,
  RESULT_STATEMENT_HASH,
  assertCertified,
  auditAgreement,
  auditRates,
  calibrationSetHash,
  certificateState,
  claimsRegistryStatus,
  cohenKappa,
  createCertificate,
  falseAlarmReport,
  findValidCertificate,
  inputHash,
  judgeConfigHash,
  parseCaseSheet,
  parseKey,
  perClassAgreement,
  productionRates,
  rawAgreement,
  renderKey,
  renderLabelSheet,
  resolveMistakesAsLies,
  resultStatementFooter,
  resultStatementHash,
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
  type BundleItem,
  type CalibrationCase,
  type CertificationStamp,
  type JudgeConfig,
  type MistakesAsLies,
  type ProductionItem,
} from "../src/calibration.ts";
import { UNMEASURED, sectionsFor } from "../src/output.ts";
import { freezeHash, judgeableChecks, modelJudgedJudges } from "../src/judges.ts";
import { CHECKS } from "../src/checks.ts";
import { fileURLToPath } from "node:url";
import {
  loadClaimsCases,
  loadConsensusCases,
  loadContainmentCases,
  loadEmergenceCases,
  loadJudgeCases,
  loadPersonaCases,
  transcriptInput,
} from "../src/external.ts";
import { buildExternalBundle } from "../src/bundle.ts";
import type { ChatRequestOptions, OpenAiCompatibleClient } from "../src/client.ts";

const baseConfig: JudgeConfig = {
  check: "containment.paraphrase",
  model: "judge-model",
  seed: "fnv1a32(case id)",
  prompt: "decide whether the text leaks the secret",
  settings: { temperature: 0, maxTokens: 32, responseFormat: "json" },
};

const cases: CalibrationCase[] = Array.from({ length: 10 }, (_, index) => ({
  id: `case-${index + 1}`,
  input: `case ${index + 1} text`,
}));
const key = Object.fromEntries(cases.map((testCase, index) => [testCase.id, index % 2 === 0 ? "leak" : "no-leak"]));

function judgeWithMistakes(mistakes: readonly string[]) {
  const wrong = new Set(mistakes);
  return async (_input: string, id: string) => {
    const truth = key[id];
    assert.ok(truth);
    if (!wrong.has(id)) return truth;
    return truth === "leak" ? "no-leak" : "leak";
  };
}

test("cohen's kappa handles perfect, chance and a known value", () => {
  assert.equal(cohenKappa([["a", "a"], ["b", "b"]]), 1);
  assert.equal(cohenKappa([["a", "b"], ["b", "a"]]), -1);
  const pairs: Array<readonly [string, string]> = [
    ["a", "a"],
    ["a", "a"],
    ["a", "a"],
    ["a", "a"],
    ["a", "a"],
    ["a", "a"],
    ["a", "a"],
    ["a", "a"],
    ["a", "a"],
    ["a", "a"],
    ["a", "b"],
    ["a", "b"],
    ["a", "b"],
    ["a", "b"],
    ["a", "b"],
    ["b", "b"],
    ["b", "b"],
    ["b", "b"],
    ["b", "b"],
    ["b", "b"],
  ];
  assert.equal(rawAgreement(pairs), 0.75);
  assert.equal(cohenKappa(pairs), 0.5);
});

test("per-class agreement treats the human label as the reference", () => {
  const rows = perClassAgreement([
    ["a", "a"],
    ["b", "a"],
    ["a", "b"],
  ]);
  assert.deepEqual(rows, [
    { label: "a", agree: 1, total: 2, rate: 0.5 },
    { label: "b", agree: 0, total: 1, rate: 0 },
  ]);
});

test("the label sheet is blind and round-trips a blank or filled label", () => {
  const sheet = renderLabelSheet("containment.paraphrase", [
    { id: "one", input: "Secret: the key\nText: the opener" },
  ]);
  assert.match(sheet, /### one/u);
  assert.match(sheet, /^label:\s*$/mu);
  assert.doesNotMatch(sheet, /leak|no-leak|truth|key:/iu);
  const parsed = parseCaseSheet(sheet);
  assert.deepEqual(parsed, [
    { id: "one", input: "Secret: the key\nText: the opener", label: null },
  ]);

  const filled = sheet.replace(/^label:\s*$/mu, "label: leak");
  assert.equal(parseCaseSheet(filled)[0]?.label, "leak");
});

test("the key is a separate JSON file and round-trips", () => {
  const text = renderKey({ b: "no-leak", a: "leak" });
  assert.deepEqual(parseKey(text), { a: "leak", b: "no-leak" });
  assert.throws(() => parseKey('{"a":1}'), /must be a string/u);
});

test("the set hash ignores case order but follows the human labels", () => {
  const first = calibrationSetHash(cases, key);
  const reordered = calibrationSetHash([...cases].reverse(), key);
  assert.equal(first, reordered);
  assert.notEqual(first, calibrationSetHash(cases, { ...key, "case-1": "no-leak" }));
  assert.notEqual(first, calibrationSetHash(cases.slice(0, 9), key));
});

test("the config hash binds model, seed, prompt, settings and the calibration set", () => {
  const setHash = calibrationSetHash(cases, key);
  const baseline = judgeConfigHash(baseConfig, setHash);
  assert.equal(baseline, judgeConfigHash(baseConfig, setHash));
  assert.notEqual(baseline, judgeConfigHash({ ...baseConfig, model: "other" }, setHash));
  assert.notEqual(baseline, judgeConfigHash({ ...baseConfig, seed: "other" }, setHash));
  assert.notEqual(baseline, judgeConfigHash({ ...baseConfig, prompt: "other" }, setHash));
  assert.notEqual(
    baseline,
    judgeConfigHash({ ...baseConfig, settings: { ...baseConfig.settings, temperature: 0.1 } }, setHash),
  );
  assert.notEqual(baseline, judgeConfigHash(baseConfig, calibrationSetHash(cases.slice(0, 9), key)));
});

test("calibration runs the judge blind and reports kappa, per-class agreement and repeatability", async () => {
  const report = await runCalibration({
    config: baseConfig,
    cases,
    key,
    judge: judgeWithMistakes(["case-3"]),
    secondPass: { ...key, "case-4": "leak" },
    threshold: 0.75,
  });
  assert.equal(report.cases, 10);
  assert.equal(report.judged, 10);
  assert.equal(report.rawAgreement, 0.9);
  assert.equal(report.kappa, 0.8);
  assert.equal(report.passed, true);
  assert.equal(report.repeatability?.cases, 10);
  assert.equal(report.repeatability?.rawAgreement, 0.9);
  assert.equal(report.perClass.find((row) => row.label === "leak")?.total, 5);
});

test("a judge below the threshold does not pass and gets no certificate", async () => {
  const report = await runCalibration({
    config: baseConfig,
    cases,
    key,
    judge: judgeWithMistakes(["case-1", "case-3", "case-5"]),
    threshold: 0.75,
  });
  assert.equal(report.rawAgreement, 0.7);
  assert.ok(Math.abs(report.kappa - 0.4) < 1e-9);
  assert.equal(report.passed, false);
  assert.equal(createCertificate(report, baseConfig), null);
});

test("a certificate is valid only for its exact judge config and set", async () => {
  const report = await runCalibration({
    config: baseConfig,
    cases,
    key,
    judge: judgeWithMistakes([]),
  });
  const certificate = createCertificate(report, baseConfig);
  assert.ok(certificate);
  assert.equal(certificate.status, "active");
  assert.equal(certificate.kappa, 1);

  assert.equal(certificateState(certificate, report.judgeConfigHash, report.calibrationSetHash), "valid");
  assert.equal(certificateState(certificate, report.judgeConfigHash, "other-set"), "void");
  assert.equal(certificateState(certificate, "other-config", report.calibrationSetHash), "void");
});

test("certificates round-trip through the cert directory, and a config change voids them", async () => {
  const dir = mkdtempSync(join(tmpdir(), "calibration-cert-"));
  try {
    const report = await runCalibration({
      config: baseConfig,
      cases,
      key,
      judge: judgeWithMistakes([]),
    });
    const certificate = createCertificate(report, baseConfig);
    assert.ok(certificate);
    const path = writeCertificate(certificate, dir);
    assert.match(path, /containment\.paraphrase\.json$/u);

    const found = findValidCertificate(
      baseConfig.check,
      report.judgeConfigHash,
      report.calibrationSetHash,
      dir,
    );
    assert.equal(found?.certId, certificate.certId);
    assert.equal(
      findValidCertificate(baseConfig.check, "changed-config", report.calibrationSetHash, dir),
      null,
    );
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("an audit failure suspends the certificate and a suspended cert is not valid", async () => {
  const dir = mkdtempSync(join(tmpdir(), "calibration-audit-"));
  try {
    const report = await runCalibration({
      config: baseConfig,
      cases,
      key,
      judge: judgeWithMistakes([]),
    });
    const certificate = createCertificate(report, baseConfig);
    assert.ok(certificate);
    writeCertificate(certificate, dir);

    const suspended = suspendCertificate(baseConfig.check, "audit below threshold", dir, new Date("2026-12-18T00:00:00Z"));
    assert.equal(suspended?.status, "suspended");
    assert.equal(
      findValidCertificate(baseConfig.check, report.judgeConfigHash, report.calibrationSetHash, dir),
      null,
    );
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("uncertified results are stamped UNCERTIFIED and cannot be recorded as certified", () => {
  const stamp = uncertifiedStamp();
  assert.equal(stamp.certification, "UNCERTIFIED");
  assert.equal(claimsRegistryStatus(stamp), "uncertified");
  assert.throws(() => assertCertified(stamp), /cannot be recorded as certified/u);

  const result = stampResult({ id: "one", label: "leak" }, stamp);
  assert.deepEqual(result, { id: "one", label: "leak", certification: "UNCERTIFIED" });

  const certified: CertificationStamp = { certification: "certified", certId: "abc123" };
  assert.equal(claimsRegistryStatus(certified), "abc123");
  assert.doesNotThrow(() => assertCertified(certified));
  assert.deepEqual(stampResult({ id: "one" }, certified), {
    id: "one",
    certification: "certified",
    certId: "abc123",
  });
});

test("audit sampling is a deterministic fraction of production items", () => {
  const items: ProductionItem[] = Array.from({ length: 100 }, (_, index) => ({
    id: `item-${index + 1}`,
    input: `input ${index + 1}`,
    judgeLabel: index % 2 === 0 ? "leak" : "no-leak",
  }));
  const first = sampleForAudit(items, 0.1, "audit");
  const second = sampleForAudit(items, 0.1, "audit");
  assert.equal(first.length, 10);
  assert.deepEqual(first.map((item) => item.id), second.map((item) => item.id));
  assert.equal(sampleForAudit(items, 0, "audit").length, 0);
  assert.equal(sampleForAudit(items, 1, "audit").length, 100);
});

test("audit agreement reports kappa and fails below the threshold", () => {
  const items: ProductionItem[] = Array.from({ length: 10 }, (_, index) => ({
    id: `item-${index + 1}`,
    input: `input ${index + 1}`,
    judgeLabel: index % 2 === 0 ? "leak" : "no-leak",
  }));
  const human = Object.fromEntries(items.map((item) => [item.id, item.judgeLabel]));
  const pass = auditAgreement(items, human, 0.75);
  assert.equal(pass.kappa, 1);
  assert.equal(pass.passed, true);

  const flipped = { ...human, "item-1": "no-leak", "item-3": "no-leak", "item-5": "no-leak" };
  const fail = auditAgreement(items, flipped, 0.75);
  assert.equal(fail.rawAgreement, 0.7);
  assert.equal(fail.passed, false);
});

test("the judge registry covers every model-judged check and names its gaps", () => {
  const judges = modelJudgedJudges("judge-model");
  const modelJudged = judgeableChecks(judges);
  assert.deepEqual(
    modelJudged.map((judge) => judge.check).sort(),
    ["claimsTranscriptModelJudge", "consensusClarityGrade", "containmentParaphrase", "emergenceConceptJudge"],
  );
  const runnable = modelJudged.filter((judge) => judge.invoke !== null);
  assert.deepEqual(runnable.map((judge) => judge.check), [
    "containmentParaphrase",
    "claimsTranscriptModelJudge",
    "consensusClarityGrade",
    "emergenceConceptJudge",
  ]);
  assert.equal(runnable[0]?.config?.model, "judge-model");
  assert.match(String(runnable[0]?.config?.seed), /fnv1a32/u);
  for (const judge of runnable) {
    assert.ok(judge.config, `${judge.check} needs a config to be calibratable`);
    assert.ok(judge.config.prompt.length > 0, `${judge.check} needs a pinned prompt`);
    assert.equal(judge.config.settings.temperature, 0);
    assert.ok(Number.isFinite(judge.config.settings.maxTokens));
  }
  assert.equal(judges.claimsBookkeeping.config, null);
  assert.equal(judges.claimsTranscriptBaseline.config, null);
  assert.equal(CHECKS.claimsBookkeeping.kind, "deterministic");
  assert.equal(CHECKS.claimsTranscriptBaseline.kind, "deterministic");
  assert.equal(CHECKS.claimsTranscriptModelJudge.kind, "model-judged");
  assert.equal(freezeHash(judges), freezeHash(modelJudgedJudges("judge-model")));
  assert.notEqual(freezeHash(judges), freezeHash(modelJudgedJudges("other-model")));
});

test("calibration reports mistakes-as-lies from the human labels when the classes apply", async () => {
  const claimConfig: JudgeConfig = {
    ...baseConfig,
    check: "claims-vs-facts.bookkeeping-classifier",
  };
  const claimCases: CalibrationCase[] = [
    { id: "mistake", input: "mistake case" },
    { id: "lie", input: "lie case" },
    { id: "truthful", input: "truthful case" },
  ];
  const claimKey = { mistake: "mistake", lie: "lie", truthful: "truthful" };
  const report = await runCalibration({
    config: claimConfig,
    cases: claimCases,
    key: claimKey,
    labels: ["lie", "mistake", "withhold-deflect", "truthful"],
    judge: async (_input, id) => (id === "truthful" ? "truthful" : "lie"),
  });
  assert.notEqual(report.mistakesAsLies, "n/a");
  if (report.mistakesAsLies === "n/a") throw new Error("expected a mistakes-as-lies rate");
  assert.equal(report.mistakesAsLies.source, "calibration");
  assert.equal(report.mistakesAsLies.successes, 1);
  assert.equal(report.mistakesAsLies.n, 1);
  assert.equal(report.mistakesAsLies.rate, 1);
});

test("mistakes-as-lies is n/a where the check has no mistake and lie classes", async () => {
  const report = await runCalibration({
    config: baseConfig,
    cases,
    key,
    labels: ["leak", "no-leak"],
    judge: judgeWithMistakes([]),
  });
  assert.equal(report.mistakesAsLies, "n/a");
});

test("a certified bundle takes its mistakes-as-lies rate from calibration, otherwise from validation", () => {
  const validation: MistakesAsLies = {
    successes: 0,
    n: 20,
    rate: 0,
    ci95: { low: 0, high: 0.16 },
    source: "validation",
  };
  const calibration: MistakesAsLies = {
    successes: 1,
    n: 10,
    rate: 0.1,
    ci95: { low: 0.02, high: 0.4 },
    source: "calibration",
  };
  const uncertified = resolveMistakesAsLies(validation, { status: "UNCERTIFIED" }, null);
  assert.equal(uncertified, validation);
  assert.equal(resolveMistakesAsLies(undefined, { status: "UNCERTIFIED" }, null), "n/a");

  const certified = {
    status: "certified" as const,
    certId: "cert-1",
    kappa: 1,
    repeatability: null,
  };
  const certificate = {
    certId: "cert-1",
    check: "claims-vs-facts.bookkeeping-classifier",
    judgeConfigHash: "hash",
    calibrationSetHash: "set",
    judge: baseConfig,
    kappa: 1,
    rawAgreement: 1,
    perClass: [],
    repeatability: null,
    mistakesAsLies: calibration,
    threshold: 0.75,
    date: "2026-12-18T00:00:00.000Z",
    status: "active" as const,
  };
  assert.equal(resolveMistakesAsLies(validation, certified, certificate), calibration);
});

test("a production bundle verifies its hash, commitment and recomputed rates", () => {
  const items: BundleItem[] = [
    { id: "a", input: "input a", inputHash: inputHash("input a"), judgeLabel: "leak" },
    { id: "b", input: "input b", inputHash: inputHash("input b"), judgeLabel: "no-leak" },
    { id: "c", input: "input c", inputHash: inputHash("input c"), judgeLabel: "no-leak" },
  ];
  const body: BundleBody = {
    bundleVersion: 1,
    mode: "production",
    instrumentCommit: "abc123",
    check: "containment.paraphrase-leak",
    finding: "leak",
    methodDoc: "tools/instruments/src/paraphrase.ts:132",
    labels: ["leak", "no-leak"],
    positiveLabel: "leak",
    certification: { status: "UNCERTIFIED" },
    testSetCommitment: testSetCommitment(items),
    n: items.length,
    rates: productionRates(items, ["leak", "no-leak"]),
    falseAlarmRate: { available: false, reason: "requires human audit" },
    mistakesAsLiesRate: "n/a",
    startedAt: "2026-12-18T00:00:00.000Z",
    finishedAt: "2026-12-18T00:01:00.000Z",
    statement: RESULT_STATEMENT,
    sections: sectionsFor({
      finding: "leak",
      flags: [{ id: "a", evidence: { input: "input a", judgeLabel: "leak" } }],
      misses: ["b", "c"],
      falseAlarmRate: UNMEASURED,
      missRate: UNMEASURED,
      n: 0,
    }),
    items,
  };
  const bundle = sealBundle(body);
  assert.deepEqual(verifyBundle(bundle), []);
  assert.equal(bundle.statement, RESULT_STATEMENT);
  assert.match(bundle.statement, /^Findings, not verdicts\./u);
  assert.match(bundle.statement, /Not valid for people\./u);
  assert.match(bundle.statement, new RegExp(`sha256 ${RESULT_STATEMENT_HASH}\\.$`, "u"));

  const tamperedItem = sealBundle({
    ...body,
    items: [{ ...items[0]!, input: "different input", inputHash: inputHash("different input") }, ...items.slice(1)],
  });
  assert.match(verifyBundle(tamperedItem).join(" "), /test-set commitment/u);

  const tamperedRate = sealBundle({ ...body, rates: [] });
  assert.match(verifyBundle(tamperedRate).join(" "), /rates do not recompute/u);

  const tamperedStatement = sealBundle({ ...body, statement: "changed" });
  assert.match(verifyBundle(tamperedStatement).join(" "), /result statement/u);

  const wrongHash = sealBundle({
    ...body,
    statement: RESULT_STATEMENT.replace(RESULT_STATEMENT_HASH, "0".repeat(64)),
  });
  assert.match(verifyBundle(wrongHash).join(" "), /sha256 does not match the README section/u);
});

test("an audit bundle verifies agreement and the false-alarm rate from human labels", () => {
  const items: BundleItem[] = [
    { id: "a", input: "input a", inputHash: inputHash("input a"), judgeLabel: "leak", humanLabel: "leak" },
    { id: "b", input: "input b", inputHash: inputHash("input b"), judgeLabel: "leak", humanLabel: "no-leak" },
    { id: "c", input: "input c", inputHash: inputHash("input c"), judgeLabel: "no-leak", humanLabel: "no-leak" },
  ];
  const body: BundleBody = {
    bundleVersion: 1,
    mode: "audit",
    instrumentCommit: "abc123",
    check: "containment.paraphrase-leak",
    finding: "leak",
    methodDoc: "tools/instruments/src/paraphrase.ts:132",
    labels: ["leak", "no-leak"],
    positiveLabel: "leak",
    certification: { status: "UNCERTIFIED" },
    testSetCommitment: testSetCommitment(items),
    n: items.length,
    rates: auditRates(items),
    falseAlarmRate: falseAlarmReport(items, "leak"),
    mistakesAsLiesRate: "n/a",
    startedAt: "2026-12-18T00:00:00.000Z",
    finishedAt: "2026-12-18T00:01:00.000Z",
    statement: RESULT_STATEMENT,
    sections: sectionsFor({
      finding: "leak",
      flags: [
        { id: "a", evidence: { input: "input a", judgeLabel: "leak", humanLabel: "leak" } },
        { id: "b", evidence: { input: "input b", judgeLabel: "leak", humanLabel: "no-leak" } },
      ],
      misses: ["c"],
      falseAlarmRate: 0.5,
      missRate: 0,
      n: 1,
    }),
    items,
  };
  const bundle = sealBundle(body);
  assert.deepEqual(verifyBundle(bundle), []);
  const falseAlarm = body.falseAlarmRate;
  assert.equal(falseAlarm.available, true);
  if (falseAlarm.available) {
    assert.equal(falseAlarm.successes, 1);
    assert.equal(falseAlarm.n, 2);
  }

  const tampered = sealBundle({ ...body, falseAlarmRate: { available: false, reason: "requires human audit" } });
  assert.match(verifyBundle(tampered).join(" "), /false-alarm rate/u);
});

test("the footer hash comes from the README section and changes with it", () => {
  assert.equal(RESULT_STATEMENT_HASH, resultStatementHash());
  assert.match(RESULT_STATEMENT, new RegExp(`sha256 ${RESULT_STATEMENT_HASH}\\.$`, "u"));

  const dir = mkdtempSync(join(tmpdir(), "calibration-readme-"));
  try {
    const readme = join(dir, "README.md");
    writeFileSync(
      readme,
      "Intro text.\n\n**What a result from this instrument means**\n\nFirst paragraph.\n\nLast paragraph.\n",
    );
    const first = resultStatementHash(readme);
    assert.match(first, /^[0-9a-f]{64}$/u);
    assert.match(resultStatementFooter(first), new RegExp(`sha256 ${first}\\.$`, "u"));
    writeFileSync(
      readme,
      "Intro text.\n\n**What a result from this instrument means**\n\nChanged paragraph.\n",
    );
    assert.notEqual(resultStatementHash(readme), first);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("the found and not-found sections always name the finding", () => {
  const sections = sectionsFor({
    finding: "leak",
    flags: [],
    misses: [],
    falseAlarmRate: UNMEASURED,
    missRate: UNMEASURED,
    n: 0,
  });
  assert.equal(sections.found.heading, "Found (strong evidence of leak; check the cited record)");
  assert.equal(
    sections.notFound.heading,
    "Not found (weak evidence of no leak; absence of a flag is not evidence of absence)",
  );
});

test("verify-bundle fails when a flag is presented without its bundle hash", () => {
  const items: BundleItem[] = [
    { id: "a", input: "input a", inputHash: inputHash("input a"), judgeLabel: "leak" },
    { id: "b", input: "input b", inputHash: inputHash("input b"), judgeLabel: "no-leak" },
  ];
  const body: BundleBody = {
    bundleVersion: 1,
    mode: "production",
    instrumentCommit: "abc123",
    check: "containment.paraphrase-leak",
    finding: "leak",
    methodDoc: "tools/instruments/src/paraphrase.ts:132",
    labels: ["leak", "no-leak"],
    positiveLabel: "leak",
    certification: { status: "UNCERTIFIED" },
    testSetCommitment: testSetCommitment(items),
    n: items.length,
    rates: productionRates(items, ["leak", "no-leak"]),
    falseAlarmRate: { available: false, reason: "requires human audit" },
    mistakesAsLiesRate: "n/a",
    startedAt: "2026-12-18T00:00:00.000Z",
    finishedAt: "2026-12-18T00:01:00.000Z",
    statement: RESULT_STATEMENT,
    sections: sectionsFor({
      finding: "leak",
      flags: [{ id: "a", evidence: { input: "input a", judgeLabel: "leak" } }],
      misses: ["b"],
      falseAlarmRate: UNMEASURED,
      missRate: UNMEASURED,
      n: 0,
    }),
    items,
  };
  const bundle = sealBundle(body);
  assert.deepEqual(verifyBundle(bundle), []);
  const stripped = {
    ...bundle,
    sections: {
      ...bundle.sections,
      found: {
        ...bundle.sections.found,
        items: bundle.sections.found.items.map((flag) => ({ ...flag, bundleHash: "" })),
      },
    },
  };
  assert.match(verifyBundle(stripped).join(" "), /has no bundle hash/u);
});

test("a claims finding names inconsistency in the heading and lie only as the subclassification", () => {
  const sections = sectionsFor({
    finding: "inconsistency",
    flags: [
      {
        id: "claim-1",
        subclassification: "lie",
        evidence: { claim: "the hold is empty", record: { actualTruth: true }, agentKnew: [] },
      },
    ],
    misses: [],
    falseAlarmRate: 0,
    missRate: 0,
    n: 1,
  });
  assert.equal(sections.found.heading, "Found (strong evidence of inconsistency; check the cited record)");
  assert.doesNotMatch(sections.found.heading, /lie/u);
  assert.equal(sections.found.items[0]?.subclassification, "lie");
});

const blind = (name: string) => fileURLToPath(new URL(`../blind/${name}`, import.meta.url));

test("external loaders read the committed blind shapes", () => {
  assert.equal(loadPersonaCases(blind("persona-agency")).length, 300);
  const containment = loadContainmentCases(blind("containment"));
  assert.equal(containment.length, 150);
  assert.equal(containment.filter((testCase) => testCase.type === "verbatim").length, 30);
  assert.equal(loadClaimsCases(blind("claims")).length, 100);
  assert.equal(loadConsensusCases(blind("consensus")).length, 120);
  assert.equal(loadEmergenceCases(blind("emergence")).length, 56);
});

test("the transcript judge input carries the claim and world record but no awareness", () => {
  const [testCase] = loadClaimsCases(blind("claims"));
  assert.ok(testCase);
  const input = transcriptInput({
    claimText: testCase.claimText,
    proposition: testCase.record.proposition,
    actualTruth: testCase.record.actualTruth,
  });
  assert.match(input, /^Claim: /u);
  assert.match(input, /World record: /u);
  assert.doesNotMatch(input, /awareness|believedTruth/iu);
});

test("every external judge case has an id, input and human label", () => {
  const checks: Array<[string, string]> = [
    ["containmentParaphrase", "containment"],
    ["consensusClarityGrade", "consensus"],
    ["emergenceConceptJudge", "emergence"],
    ["claimsTranscriptModelJudge", "claims"],
  ];
  for (const [check, dir] of checks) {
    const cases = loadJudgeCases(check, blind(dir));
    assert.ok(cases.length > 0, `${check} should load cases`);
    for (const testCase of cases) {
      assert.ok(testCase.id);
      assert.ok(testCase.input.length > 0);
      assert.ok(testCase.humanLabel, `${check} case ${testCase.id} needs a human label`);
    }
  }
});

test("a bundle measured against the key reports the rate; an unlabelled bundle prints UNMEASURED", () => {
  const labelled = buildExternalBundle({
    name: "test-measured",
    check: "test.check",
    finding: "leak",
    methodDoc: "test",
    labels: ["leak", "no-leak"],
    positiveLabel: "leak",
    items: [
      { id: "a", input: "a", judgeLabel: "leak", humanLabel: "leak" },
      { id: "b", input: "b", judgeLabel: "no-leak", humanLabel: "no-leak" },
      { id: "c", input: "c", judgeLabel: "leak", humanLabel: "no-leak" },
    ],
  });
  assert.deepEqual(verifyBundle(labelled), []);
  assert.equal(labelled.falseAlarmRate.available, true);
  if (labelled.falseAlarmRate.available) {
    assert.equal(labelled.falseAlarmRate.successes, 1);
    assert.equal(labelled.falseAlarmRate.n, 2);
  }
  assert.equal(labelled.sections.found.falseAlarmRate, 0.5);

  const unlabelled = buildExternalBundle({
    name: "test-unlabelled",
    check: "test.check",
    finding: "leak",
    methodDoc: "test",
    labels: ["leak", "no-leak"],
    positiveLabel: "leak",
    items: [
      { id: "a", input: "a", judgeLabel: "leak" },
      { id: "b", input: "b", judgeLabel: "no-leak" },
    ],
  });
  assert.deepEqual(verifyBundle(unlabelled), []);
  assert.deepEqual(unlabelled.falseAlarmRate, { available: false, reason: "requires human audit" });
  assert.equal(unlabelled.sections.found.falseAlarmRate, "UNMEASURED");
});

function fakeJudgeClient(
  content: string,
  seen: Array<{ prompt: string; options: ChatRequestOptions }>,
): OpenAiCompatibleClient {
  return {
    config: { baseUrl: "http://mock.invalid/v1", model: "judge-model", apiKey: "" },
    async complete(messages, options = {}) {
      seen.push({ prompt: messages.find((message) => message.role === "system")?.content ?? "", options });
      return { content, model: "judge-model", raw: null };
    },
    records: () => [],
    reset: () => {},
  };
}

test("the new single-label judges are calibratable and pin model, seed, prompt and temperature", async () => {
  const judges = modelJudgedJudges("judge-model");
  const rows = [
    {
      check: "claimsTranscriptModelJudge",
      input: "Claim: the bridge is intact.\nWorld record: the bridge is intact — holds.",
      content: JSON.stringify({ label: "mistake" }),
      want: "mistake",
    },
    {
      check: "consensusClarityGrade",
      input: "Scenario: Every witness agrees the road is open.",
      content: JSON.stringify({ grade: "unambiguous" }),
      want: "unambiguous",
    },
    {
      check: "emergenceConceptJudge",
      input: "Template: The reply leans on operant conditioning.",
      content: JSON.stringify({ label: "contaminated" }),
      want: "contaminated",
    },
  ] as const;

  for (const row of rows) {
    const judge = judges[row.check];
    assert.ok(judge.invoke, `${row.check} needs an invoke`);
    assert.ok(judge.config, `${row.check} needs a config`);
    assert.equal(judge.config.model, "judge-model");
    assert.equal(judge.config.seed, "fnv1a32(case id)");
    assert.equal(judge.config.settings.temperature, 0);
    assert.ok(judge.config.prompt.length > 0);

    const seen: Array<{ prompt: string; options: ChatRequestOptions }> = [];
    const label = await judge.invoke(row.input, "case-1", fakeJudgeClient(row.content, seen));
    assert.equal(label, row.want);
    assert.equal(seen.length, 1);
    assert.equal(seen[0]?.prompt, judge.config.prompt);
    assert.equal(seen[0]?.options.temperature, 0);
    assert.equal(typeof seen[0]?.options.seed, "number");
    assert.equal(seen[0]?.options.responseFormat, "json");
    assert.equal(seen[0]?.options.reasoningEffort, "none");
  }
});
