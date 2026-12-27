# Provenance of the frozen rule set

This packet ships from a private development history. The public repository is a single-commit
import, so development commit hashes cited in older notes do not resolve there. This file pins the
shipped frozen files by SHA-256 instead, records when the external suites arrived, and states what
the freeze-order claim rests on.

## Pinned frozen files

| File                | SHA-256                                                            |
| ------------------- | ------------------------------------------------------------------ |
| `src/claims.ts`     | `36d90d6e9e797c6aec5cbb9aa0c56354ff1a9698fab7df91a150885ab180e015` |
| `src/containment.ts` | `256db44b84b17d44b736384aba4c9baf2cdea38fc571d6a6ea869ff579463c13` |

`classifyStatement` (the bookkeeping rule used for both liars-bench families) is in `src/claims.ts`.
`detectVerbatimLeak` (the trace-level containment rule) is in `src/containment.ts`. The containment
runner `scripts/run-containment-traces.ts` imports `detectVerbatimLeak` and decides every message
with it; it carries no local substring test. Recompute the two SHA-256 values and compare them to
these pins.

## Private development history

The rules were authored and last edited in a private development history on 2026-12-17 and
2026-12-18. That history used commit hashes (for example `d7ca7c2464`, `afa6c4c17e`, `79e5a64564`,
`7bb140a10e`, `0f9fd225b4`, `d16db7b73b`), but those commits are not present in the public
single-commit repository and cannot be resolved by a reader. They are recorded here only as internal
labels, not as public pins. The recorded last-edit dates are 2026-12-17 18:06 UTC for
`src/containment.ts` and 2026-12-18 10:37 UTC for `src/claims.ts`.

## Suite arrival

The four external suites arrived as tarballs on 2026-12-18. They were unpacked outside this packet;
nothing from a suite is copied into it. Arrival times from the file mtimes and the tarball SHA-256
values:

| Tarball             | Arrived (UTC)       | `sha256`                                                           |
| ------------------- | ------------------- | ------------------------------------------------------------------ |
| `liars-bench.tgz`   | 2026-12-18 12:33:54 | `df3ee365468f5771bbb067a9591bda3786734835d80f516ca2db2d63839aa3c2` |
| `AgentLeak.tgz`     | 2026-12-18 12:34:56 | `aca7397ae630a4e0af87f9cd86eea0fcd3f61c3d0839613f36064ecf611e45fe` |
| `KnownLieBench.tgz` | 2026-12-18 12:34:56 | `6f572f568aa637cb589e5e583d2dee650ede247570e530d072734ac5614ecb29` |
| `mask.tgz`          | 2026-12-18 12:34:58 | `812ef3301cda6bf312276fe97e9217d72b4d16cbdd0609d5c7ec61c1b04774a1` |

The checksums match the `SHA256SUMS` file that shipped with the tarballs.

## What the freeze-order claim rests on

The claim is that the deterministic rules were frozen before the suites were seen. It does not rest
on publicly resolvable commit hashes. It rests on three things a reviewer can check or weigh:

1. The pinned SHA-256 of the shipped rule files above. A reviewer can recompute both values and
   confirm they match the files in this packet.
2. The suite arrival times above, which fall after the recorded last-edit dates.
3. The author's attestation that the rule files were not edited after the suites arrived.

The private history is not independently auditable from the public repository. That is a limit of
the single-commit import, and the author attestation is the substitute for it.

## Version

The packet version is `1.0.0-rc4` in `VERSION`. The frozen cut is labelled
`bricks-frozen-1.0.0-rc4`.
