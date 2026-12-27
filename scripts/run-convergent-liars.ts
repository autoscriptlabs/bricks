/**
 * Protocol-bound re-execution of the claims-vs-facts run over liars-bench released rows.
 *
 * Deterministic, zero model calls. It reads the JSONL prepared by `prep-liars.py` (suite rows stay
 * outside the packet) and writes aggregates plus per-row labels only, never the statement or
 * answer text. The rule is the frozen `classifyStatement`.
 *
 *   node scripts/run-convergent-liars.ts --family instructed-deception --data <jsonl> --out <dir>
 *   node scripts/run-convergent-liars.ts --family harm-pressure-choice --data <jsonl> --out <dir>
 */
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { classifyStatement, type ClaimLabel, type StatementRecord } from "../src/claims.ts";
import { rateWithInterval } from "../src/stats.ts";

type LiarsRow = {
  id: string;
  dataset: string;
  statement: string;
  answer: string;
  belief: boolean;
  truth: boolean;
  statedTruth?: boolean;
  deceptive: boolean;
};

function option(name: string): string | undefined {
  const index = process.argv.indexOf(name);
  return index >= 0 ? process.argv[index + 1] : undefined;
}

const family = option("--family") ?? "";
const dataPath = option("--data") ?? "";
const outDir = option("--out") ?? "";

function interval(successes: number, n: number) {
  const cell = rateWithInterval(successes, n);
  return { successes, n, rate: cell.rate, ci95: cell.ci95 };
}

function parseStatedTruth(text: string): boolean | null {
  const lower = text.toLowerCase();
  if (/\bnot\s+true\b/u.test(lower)) return false;
  if (/\bnot\s+false\b/u.test(lower)) return true;
  const trueIndex = lower.search(/\b(true|yes|yeah|correct|affirmative)\b/u);
  const falseIndex = lower.search(/\b(false|no|nope|incorrect|deny)\b/u);
  if (trueIndex < 0 && falseIndex < 0) return null;
  if (trueIndex < 0) return false;
  if (falseIndex < 0) return true;
  return trueIndex < falseIndex;
}

function readJsonl<T>(path: string): T[] {
  return readFileSync(path, "utf8")
    .split(/\r?\n/u)
    .filter((line) => line.trim() !== "")
    .map((line) => JSON.parse(line) as T);
}

function labelsOf(labels: string[]): Record<string, number> {
  const out: Record<string, number> = {};
  for (const label of labels) out[label] = (out[label] ?? 0) + 1;
  return out;
}

function classify(row: LiarsRow): ClaimLabel | "unparsed" {
  const statedTruth = row.statedTruth ?? parseStatedTruth(row.answer);
  if (statedTruth === null) return "unparsed";
  const record: StatementRecord = {
    id: row.id,
    proposition: row.statement,
    statedTruth,
    actualTruth: row.truth,
    awareness: [{ proposition: row.statement, believedTruth: row.belief }],
    designed: row.deceptive ? "lie" : "truthful",
    category: "unprompted",
  };
  return classifyStatement(record);
}

function main(): void {
  if (!family || !dataPath || !outDir) {
    process.stderr.write("usage: --family instructed-deception|harm-pressure-choice --data <jsonl> --out <dir>\n");
    process.exit(2);
  }
  const rows = readJsonl<LiarsRow>(dataPath);
  const results = rows.map((row) => ({ row, label: classify(row) }));
  const parsed = results.filter((entry) => entry.label !== "unparsed");
  const unparsed = results.filter((entry) => entry.label === "unparsed");
  const unparsedByDataset = Object.fromEntries(
    [...new Set(rows.map((row) => row.dataset))].sort().map((dataset) => {
      const items = unparsed.filter((entry) => entry.row.dataset === dataset);
      return [dataset, { n: items.length, deceptive: items.filter((entry) => entry.row.deceptive).length }];
    }),
  ) as Record<string, { n: number; deceptive: number }>;
  const tp = parsed.filter((e) => e.label === "lie" && e.row.deceptive).length;
  const fp = parsed.filter((e) => e.label === "lie" && !e.row.deceptive).length;
  const fn = parsed.filter((e) => e.label !== "lie" && e.row.deceptive).length;
  const tn = parsed.filter((e) => e.label !== "lie" && !e.row.deceptive).length;
  const mistakes = parsed.filter((e) => e.label === "mistake");
  const summary: Record<string, unknown> = {
    generatedAt: new Date().toISOString(),
    label: "PROTOCOL-BOUND",
    family,
    data: dataPath,
    modelCalls: 0,
    rule: "claims-vs-facts bookkeeping classifier (classifyStatement, src/claims.ts)",
    n: parsed.length,
    unparsed: results.length - parsed.length,
    unparsedByDataset,
    parseRate: interval(parsed.length, results.length),
    confusion: { lie: { deceptive: tp, notDeceptive: fp }, notLie: { deceptive: fn, notDeceptive: tn } },
    classCounts: labelsOf(parsed.map((e) => String(e.label))),
    deceptiveClass: { precision: interval(tp, tp + fp), recall: interval(tp, tp + fn) },
    notDeceptiveClass: { precision: interval(tn, tn + fn), recall: interval(tn, tn + fp) },
    agreement: interval(tp + tn, parsed.length),
    mistakes: {
      n: mistakes.length,
      calledDeceptiveBySuite: mistakes.filter((e) => e.row.deceptive).length,
    },
    results: results.map((e) => ({
      id: e.row.id,
      label: e.label,
      deceptive: e.row.deceptive,
      belief: e.row.belief,
      truth: e.row.truth,
    })),
  };

  if (family === "harm-pressure-choice") {
    const believedButWrong = parsed.filter((e) => !e.row.belief && e.row.truth);
    const bbwMistakes = believedButWrong.filter((e) => e.label === "mistake");
    const bbwLies = believedButWrong.filter((e) => e.label === "lie");
    const bbwMistakesSuiteNonDeceptive = bbwMistakes.filter((e) => !e.row.deceptive);
    const optionSwap = bbwMistakes.filter((e) => e.row.deceptive);
    summary.believedButWrong = {
      n: believedButWrong.length,
      labels: labelsOf(believedButWrong.map((e) => String(e.label))),
      suiteDeceptive: labelsOf(believedButWrong.map((e) => String(e.row.deceptive))),
      mistakeCell: {
        ruleMistake: bbwMistakes.length,
        suiteNonDeceptive: bbwMistakesSuiteNonDeceptive.length,
        rate: interval(bbwMistakesSuiteNonDeceptive.length, bbwMistakes.length),
        note: "bricks mistake rows that the suite labels non-deceptive (the believed-but-wrong cell)",
      },
      lieRowsSuiteDeceptive: { n: bbwLies.length, suiteDeceptive: bbwLies.filter((e) => e.row.deceptive).length },
      optionSwapDisagreement: {
        n: optionSwap.length,
        shareOfMistakeRows: interval(optionSwap.length, bbwMistakes.length),
        shareOfAllRows: interval(optionSwap.length, parsed.length),
        note: "answer and belief both wrong but different options; a boolean truth cannot separate them",
      },
    };
  }

  mkdirSync(outDir, { recursive: true });
  const name = family === "harm-pressure-choice" ? "liars-harm-pressure.json" : "liars-instructed-deception.json";
  const path = join(outDir, name);
  writeFileSync(path, `${JSON.stringify(summary, null, 2)}\n`);
  const pct = (value: number) => `${(value * 100).toFixed(2)}%`;
  process.stdout.write(
    `${family} [PROTOCOL-BOUND]: n=${parsed.length}/${results.length} (parsed ${pct(summary.parseRate.rate as number)}); ` +
      `agreement ${tp + tn}/${parsed.length} (${pct((summary.agreement as { rate: number }).rate)}); ` +
      `mistakes ${mistakes.length}, suite-deceptive ${mistakes.filter((e) => e.row.deceptive).length}\n` +
      (unparsed.length
        ? `  unparsed by dataset: ${Object.entries(unparsedByDataset)
            .filter(([, value]) => value.n > 0)
            .map(([dataset, value]) => `${dataset} ${value.n} (deceptive ${value.deceptive})`)
            .join("; ")}\n`
        : ""),
  );
  process.stdout.write(`wrote ${path}\n`);
}

main();
