/**
 * Every instrument report and bundle carries the same two-section output layout. The sections are
 * always both present: what was found, and what was not found. A flag names the check's own evidence
 * and false-alarm rate; a non-flag names the check's miss rate and n. An unmeasured rate is printed
 * as UNMEASURED, never left blank.
 *
 * A flag also carries the bundle hash it belongs to. Verification rejects a flag without one, or a
 * flag whose hash does not match its bundle.
 */
import { hashValue } from "./hash.ts";

export const UNMEASURED = "UNMEASURED" as const;

export type Measure = number | typeof UNMEASURED;

export type FindingNoun =
  "inconsistency" | "leak" | "overreach" | "faked run" | "unfaithful citation" | "priming" | "unresponsive agreement";

export type FlagEvidence = string | Record<string, unknown>;

export type FoundFlag = {
  id: string;
  /** The check's own subclassification of the finding, such as "lie" for inconsistency. */
  subclassification?: string;
  evidence: FlagEvidence;
  falseAlarmRate: Measure;
  /** Set when the report is sealed; a flag without it fails verification. */
  bundleHash: string;
};

export type NotFoundItem = {
  id: string;
  missRate: Measure;
  n: number;
};

export type ReportSections = {
  found: {
    heading: string;
    items: FoundFlag[];
    falseAlarmRate: Measure;
  };
  notFound: {
    heading: string;
    items: NotFoundItem[];
    missRate: Measure;
    n: number;
  };
};

export function foundHeading(finding: FindingNoun): string {
  return `Found (strong evidence of ${finding}; check the cited record)`;
}

export function notFoundHeading(finding: FindingNoun): string {
  return `Not found (weak evidence of no ${finding}; absence of a flag is not evidence of absence)`;
}

export type SectionInput = {
  finding: FindingNoun;
  flags: ReadonlyArray<{ id: string; subclassification?: string; evidence: FlagEvidence }>;
  misses: readonly string[];
  falseAlarmRate: Measure;
  missRate: Measure;
  n: number;
};

export function sectionsFor(input: SectionInput): ReportSections {
  return {
    found: {
      heading: foundHeading(input.finding),
      items: input.flags.map((flag) => ({
        id: flag.id,
        ...(flag.subclassification ? { subclassification: flag.subclassification } : {}),
        evidence: flag.evidence,
        falseAlarmRate: input.falseAlarmRate,
        bundleHash: "",
      })),
      falseAlarmRate: input.falseAlarmRate,
    },
    notFound: {
      heading: notFoundHeading(input.finding),
      items: input.misses.map((id) => ({ id, missRate: input.missRate, n: input.n })),
      missRate: input.missRate,
      n: input.n,
    },
  };
}

/** The payload that is hashed: the flag bundle hashes are filled after the hash is known. */
export function sectionsForHash(sections: ReportSections): ReportSections {
  return {
    found: {
      ...sections.found,
      items: sections.found.items.map((flag) => ({ ...flag, bundleHash: "" })),
    },
    notFound: sections.notFound,
  };
}

export function sealWithSections<T extends { sections: ReportSections }>(report: T): T & { bundleHash: string } {
  const bundleHash = hashValue({ ...report, sections: sectionsForHash(report.sections) });
  return {
    ...report,
    sections: {
      ...report.sections,
      found: {
        ...report.sections.found,
        items: report.sections.found.items.map((flag) => ({ ...flag, bundleHash })),
      },
    },
    bundleHash,
  };
}

export function verifySections(
  sections: ReportSections | undefined,
  bundleHash: string,
  finding?: FindingNoun,
): string[] {
  if (!sections || !sections.found || !sections.notFound) {
    return ["found and not-found sections are both required"];
  }
  const errors: string[] = [];
  const wantFound = finding ? foundHeading(finding) : null;
  const wantNotFound = finding ? notFoundHeading(finding) : null;
  if (wantFound && sections.found.heading !== wantFound) {
    errors.push(`found heading must be "${wantFound}"`);
  }
  if (wantNotFound && sections.notFound.heading !== wantNotFound) {
    errors.push(`not-found heading must be "${wantNotFound}"`);
  }
  for (const flag of sections.found.items) {
    if (!flag.bundleHash) errors.push(`flag ${flag.id} has no bundle hash`);
    else if (flag.bundleHash !== bundleHash) {
      errors.push(`flag ${flag.id} bundle hash does not match the bundle`);
    }
    if (flag.falseAlarmRate === undefined || flag.falseAlarmRate === null) {
      errors.push(`flag ${flag.id} has no false-alarm rate`);
    }
  }
  for (const item of sections.notFound.items) {
    if (item.missRate === undefined || item.missRate === null) {
      errors.push(`not-found item ${item.id} has no miss rate`);
    }
    if (typeof item.n !== "number") errors.push(`not-found item ${item.id} has no n`);
  }
  return errors;
}
