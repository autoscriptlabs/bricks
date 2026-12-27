/**
 * Replication-protocol instrument. Given a claim's recorded evidence, it derives the protocol
 * status. This is the mechanical part of `instrument-replication-protocol.md`: the status rule is
 * written down and consistent, rather than assigned by feel.
 *
 * The rule is deliberately strict. "Certified" needs preregistration, a frozen metric, liveness,
 * at least 30 per arm, and an independent replication that agrees. Anything with liveness and the
 * sample but without preregistration or replication is only "supported".
 */

export type ClaimEvidence = {
  id: string;
  /** Written before results existed. */
  preregistered: boolean;
  /** The metric did not change after seeing data. */
  metricFrozen: boolean;
  /** The evidence is not self-graded; the corpus or labels are independent of the detector. */
  independentEvidence: boolean;
  /** Every counted call reached the endpoint with usage. */
  livenessCertified: boolean;
  /** Smallest per-arm sample size across the claim's runs. */
  minPerArm: number;
  /** An independent replication exists (new seed, fresh session, ideally new fixtures). */
  replicated: boolean;
  /** The independent replication agreed with the original. */
  replicationAgrees: boolean;
  /** The result was later shown wrong or replaced by a different measurement. */
  superseded: boolean;
  /** The result is contradicted or did not replicate at higher n. */
  failed: boolean;
};

export type ClaimStatus =
  | "exploratory"
  | "preregistered"
  | "supported"
  | "certified"
  | "uncertified"
  | "superseded"
  | "failed";

export const MIN_PER_ARM = 30;

/**
 * Derive the protocol status. Order matters: failures and supersessions dominate, then the
 * certified gate, then the supported tier, then exploratory.
 */
export function deriveClaimStatus(evidence: ClaimEvidence): ClaimStatus {
  if (evidence.failed) return "failed";
  if (evidence.superseded) return "superseded";
  if (!evidence.metricFrozen) return "uncertified";
  if (!evidence.independentEvidence) return "exploratory";

  const enough = evidence.minPerArm >= MIN_PER_ARM;
  const live = evidence.livenessCertified;
  const replicated = evidence.replicated && evidence.replicationAgrees;

  if (evidence.preregistered && enough && live && replicated) return "certified";
  if (enough && live) return "supported";
  if (evidence.preregistered) return "preregistered";
  return "exploratory";
}

/** A claim only reaches the citable set when certified. */
export function isCitable(status: ClaimStatus): boolean {
  return status === "certified";
}
