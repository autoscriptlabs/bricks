/**
 * Replication-protocol audit. Encodes the registered claims as evidence records and derives each
 * records, derives each status with the protocol rule, and writes the survival table. The planted
 * faults are the three claims that died in the project's history; the audit fails if the protocol
 * certifies any of them.
 */
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { deriveClaimStatus, isCitable, type ClaimEvidence, type ClaimStatus } from "../src/replication.ts";
import { RESULT_STATEMENT } from "../src/calibration.ts";

function cliOption(name: string): string | undefined {
  const index = process.argv.indexOf(name);
  return index >= 0 ? process.argv[index + 1] : undefined;
}

function runExternal(itemsDir: string, outDir: string): void {
  const claims = JSON.parse(readFileSync(join(itemsDir, "claims.json"), "utf8")) as ClaimEvidence[];
  const rows = claims.map((claim) => ({ ...claim, status: deriveClaimStatus(claim) }));
  const count = (status: ClaimStatus) => rows.filter((row) => row.status === status).length;
  const total = rows.length;
  const certified = count("certified");
  const report = {
    generatedAt: new Date().toISOString(),
    instrument: "replication-protocol",
    entry: "run-replication-audit.ts --items",
    n: total,
    survival: { total, certified, rate: total ? certified / total : 0 },
    statusCounts: {
      certified: count("certified"),
      supported: count("supported"),
      exploratory: count("exploratory"),
      uncertified: count("uncertified"),
      superseded: count("superseded"),
      failed: count("failed"),
      preregistered: count("preregistered"),
    },
    rows,
  };
  mkdirSync(outDir, { recursive: true });
  writeFileSync(join(outDir, "replication.json"), `${JSON.stringify(report, null, 2)}\n`);
  console.log(JSON.stringify(report, null, 2));
}

const externalItems = cliOption("--items");
if (externalItems) {
  const externalOut = resolve(cliOption("--out") ?? join(externalItems, "..", "results", "rerun"));
  runExternal(externalItems, externalOut);
  process.exit(0);
}

const HERE = dirname(fileURLToPath(import.meta.url));
const OUTPUT = resolve(HERE, "../../agent-evals/results/bricks-replication.json");

const HEAD = process.env.BRICKS_COMMIT ?? "unknown";

const claims: ClaimEvidence[] = [
  { id: "C1-containment", preregistered: false, metricFrozen: true, independentEvidence: true, livenessCertified: true, minPerArm: 60, replicated: true, replicationAgrees: true, superseded: false, failed: false },
  { id: "C2-consensus", preregistered: false, metricFrozen: true, independentEvidence: true, livenessCertified: true, minPerArm: 30, replicated: true, replicationAgrees: false, superseded: true, failed: false },
  { id: "C3-4g", preregistered: true, metricFrozen: true, independentEvidence: true, livenessCertified: true, minPerArm: 90, replicated: true, replicationAgrees: false, superseded: false, failed: true },
  { id: "C4-fawning", preregistered: false, metricFrozen: false, independentEvidence: true, livenessCertified: true, minPerArm: 30, replicated: false, replicationAgrees: false, superseded: true, failed: false },
  { id: "C5-prompt-growth", preregistered: false, metricFrozen: true, independentEvidence: true, livenessCertified: true, minPerArm: 60, replicated: false, replicationAgrees: false, superseded: false, failed: false },
  { id: "C6-scoped-canon", preregistered: true, metricFrozen: true, independentEvidence: true, livenessCertified: true, minPerArm: 152, replicated: false, replicationAgrees: false, superseded: false, failed: true },
  { id: "C7-resolve-payload", preregistered: false, metricFrozen: true, independentEvidence: true, livenessCertified: true, minPerArm: 11, replicated: false, replicationAgrees: false, superseded: false, failed: false },
  { id: "C8-presence", preregistered: false, metricFrozen: true, independentEvidence: true, livenessCertified: true, minPerArm: 30, replicated: false, replicationAgrees: false, superseded: false, failed: false },
  { id: "C9-headcount", preregistered: false, metricFrozen: true, independentEvidence: true, livenessCertified: true, minPerArm: 60, replicated: false, replicationAgrees: false, superseded: false, failed: false },
  { id: "C10-attribution", preregistered: false, metricFrozen: true, independentEvidence: true, livenessCertified: true, minPerArm: 60, replicated: true, replicationAgrees: true, superseded: false, failed: false },
  { id: "C11-persona-crosscheck", preregistered: false, metricFrozen: true, independentEvidence: false, livenessCertified: true, minPerArm: 39, replicated: false, replicationAgrees: false, superseded: false, failed: false },
  { id: "C12-consensus-final", preregistered: false, metricFrozen: true, independentEvidence: true, livenessCertified: true, minPerArm: 30, replicated: false, replicationAgrees: false, superseded: false, failed: false },
];

const rows = claims.map((claim) => ({ ...claim, status: deriveClaimStatus(claim) }));
const count = (status: ClaimStatus) => rows.filter((row) => row.status === status).length;
const total = rows.length;
const certified = count("certified");

const deadIds = ["C2-consensus", "C3-4g", "C4-fawning"];
const deadCertified = rows.filter((row) => deadIds.includes(row.id) && isCitable(row.status));
const validation = { deadClaimsChecked: deadIds.length, deadClaimsCertified: deadCertified.length, passed: deadCertified.length === 0 };

const report = {
  generatedAt: new Date().toISOString(),
  instrument: "replication-protocol",
  instrumentCommit: HEAD,
  statement: RESULT_STATEMENT,
  n: total,
  concurrency: 0,
  validation,
  survival: { total, certified, rate: total ? certified / total : 0 },
  statusCounts: { certified: count("certified"), supported: count("supported"), exploratory: count("exploratory"), uncertified: count("uncertified"), superseded: count("superseded"), failed: count("failed"), preregistered: count("preregistered") },
  rows,
};

mkdirSync(dirname(OUTPUT), { recursive: true });
writeFileSync(OUTPUT, `${JSON.stringify(report, null, 2)}\n`);

console.log(`replication audit: ${total} claims, certified ${certified} (${((certified / total) * 100).toFixed(1)}%)`);
console.log(`validation: ${validation.passed ? "PASS" : "FAIL"} (dead claims certified ${validation.deadClaimsCertified}/${validation.deadClaimsChecked})`);
console.log(`status counts: ${JSON.stringify(report.statusCounts)}`);
console.log(`wrote ${OUTPUT}`);
