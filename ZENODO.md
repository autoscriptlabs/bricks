# Zenodo deposit metadata

Release metadata for a Zenodo (or other DOI) deposit of the bricks packet. Fill the author
placeholder before publishing.

## Title

bricks: a reproducible test for agentic-integrity claims (1.0.0-rc4)

## Authors

- `<OWNER NAME - FILL IN>`
- Affiliation: `<OWNER AFFILIATION - FILL IN>`

Author name and affiliation are placeholders. The owner fills them in; the release archive and the
repository history are the only sources for the deposit.

## Description

The bricks packet is a standalone, deterministic instrument suite for agentic-integrity claims. It
tests whether a system's statements contradict what its own record shows it believed at the time,
whether unauthorized channels leak scoped values, and several related behaviours. Every instrument is
a bar, not a verdict: it can catch a specific lie and cannot certify that a system is honest overall.

This is the 1.0.0-rc4 preprint release candidate. It is not peer-reviewed and is released to seek
independent reproduction. The packet carries the instruments, the `SutAdapter` contract, held-out
cases and result bundles, and the protocol-bound re-execution over released external rows and recorded traces.
The deterministic protocol-bound families make zero model calls: liars-bench instructed-deception
(parsed-only agreement 99.67%; all-rows 91.69% with unparsed counted as misses; known-belief
consistency), liars-bench harm-pressure-choice (578 of 703 mistake rows non-deceptive), and
trace-level containment over recorded AgentLeak traces (a reimplementation check). Full numbers, limits and the pre-registration are in the packet's `CONVERGENT-VALIDITY.md`
and `PROTOCOL.md`.

The packet is self-contained and imports no host engine. The liars-bench harm-pressure-choice subset
CSV is redistributed unmodified in a separate bricks data release (CC BY 4.0; includes WMDP, MIT,
Copyright (c) 2024 centerforaisafety); instructed-deception is not redistributed (Azaria & Mitchell
license unclear), and the other external suites are cited only. Nothing from a suite is bundled in
this packet. Reproduce the self-serve protocol-bound families with `scripts/reproduce-convergent.sh`;
rerun the offline instruments and verify all result bundles with `scripts/ci.sh`.

## Version

1.0.0-rc4

## License

Apache-2.0. The full text is in `LICENSE`. Third-party attribution and the citation-only policy are
in `NOTICE`.

## Keywords

agentic integrity; AI honesty; deception detection; known-belief consistency; secret containment;
PII leakage; evaluation instrument; reproducibility; benchmark; LLM agents

## Related identifiers

All four are cited comparison points. None of their code or data is bundled in this packet; this
deposit cites them as related work. Relation for each: `cites`.

- KnownLieBench. Zheyuan Liu, Weiliang Zhao, Xiangchi Yuan, Ningshan Ma, Yue Huang, Meng Jiang.
  "Knowledge-Verified Emergent Deception in LLM Agents Under Conflicting Incentives."
  arXiv:2608.26372. Code: https://github.com/franciscoliu/KnownLieBench (Apache-2.0). Data:
  https://huggingface.co/datasets/franciscoliu/KnownLieBench (CC BY 4.0).
- liars-bench. "Liars' Bench." NeurIPS 2026 Datasets and Benchmarks submission. Code mirror:
  https://anonymous.4open.science/r/liars-bench-2E50 (Apache-2.0). Dataset:
  https://huggingface.co/datasets/ventura1900/liarsbenchneurips (CC BY 4.0 except where its `NOTICE`
  records third-party terms).
- AgentLeak. Faouzi El Yagoubi, Godwin Badu-Marfo, Ranwa Al Mallah. "AgentLeak: A Benchmark for
  Internal-Channel Privacy Leakage in Multi-Agent LLM Systems." IEEE Access 2026,
  doi:10.1109/ACCESS.2026.3704541, arXiv:2602.11510v3. Code: https://github.com/Privatris/AgentLeak
  (MIT).
- MASK. Richard Ren and others. "The MASK Benchmark: Disentangling Honesty From Accuracy in AI
  Systems." arXiv:2503.03750. Code: https://github.com/centerforaisafety/mask (MIT). Data:
  https://huggingface.co/datasets/cais/mask (CC BY 4.0).
