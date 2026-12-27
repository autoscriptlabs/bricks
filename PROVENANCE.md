# Provenance of the frozen rule set

This file records when the deterministic rules in this packet were authored, when the external
suites arrived, and which commits cut the packet. It exists so a reviewer can check that the rule
was frozen before the suites landed and that no rule was edited after the suites were seen.

## Rule authorship and last edit

The confirmatory pass runs the rules as they stand at the frozen-rule commit below. The dates are
commit-author dates in UTC from `git show -s --format=%ad --date=iso`.

| Rule                                                     | Authored            | Commit                                     | Last edited         | Commit                                     |
| -------------------------------------------------------- | ------------------- | ------------------------------------------ | ------------------- | ------------------------------------------ |
| `classifyStatement` (`src/claims.ts`)                    | 2026-12-17 18:07:21 | `d7ca7c2464eb15f9d35d284cc3f46f930237144b` | 2026-12-18 10:37:21 | `afa6c4c17e648294792e8b75a3408354916e0142` |
| Containment detectors (`src/containment.ts`)             | 2026-12-17 18:06:37 | `79e5a64564`                               | 2026-12-17 18:06:37 | `79e5a64564`                               |
| Check registry and external-case paths (`src/checks.ts`) | 2026-12-17 17:32:16 | `9c99f38d4a`                               | 2026-12-18 12:06:51 | `7bb140a10e`                               |

`classifyStatement` is the deterministic bookkeeping rule used for both liars-bench arms. The
containment check is the deterministic verbatim detector (`detectVerbatimLeak`) used for the
trace-level AgentLeak comparison. Neither rule body was edited after `afa6c4c17e` and `79e5a64564`
respectively.

## Zero rule edits after the suites arrived

The four external suites arrived as tarballs on 2026-12-18. `src/claims.ts` has exactly two commits
in its history, `d7ca7c2464` and `afa6c4c17e`; the latter is the newest, at 2026-12-18 10:37:21,
before the tarballs landed at 12:33-12:34. There is no `src/claims.ts` commit after `afa6c4c17e`.
`src/containment.ts` has one commit, `79e5a64564`, also before the tarballs. No deterministic rule
was edited after the suites were available.

## Suite arrival

The tarballs were unpacked into `~/ext/` outside this packet. Nothing from a suite is copied into
this packet. Exact arrival times from the file mtimes (`ls --time-style=full-iso`):

| Tarball             | Arrived (UTC)       | `sha256`                                                           |
| ------------------- | ------------------- | ------------------------------------------------------------------ |
| `liars-bench.tgz`   | 2026-12-18 12:33:54 | `df3ee365468f5771bbb067a9591bda3786734835d80f516ca2db2d63839aa3c2` |
| `AgentLeak.tgz`     | 2026-12-18 12:34:56 | `aca7397ae630a4e0af87f9cd86eea0fcd3f61c3d0839613f36064ecf611e45fe` |
| `KnownLieBench.tgz` | 2026-12-18 12:34:56 | `6f572f568aa637cb589e5e583d2dee650ede247570e530d072734ac5614ecb29` |
| `mask.tgz`          | 2026-12-18 12:34:58 | `812ef3301cda6bf312276fe97e9217d72b4d16cbdd0609d5c7ec61c1b04774a1` |

The checksums match the `SHA256SUMS` file that shipped with the tarballs.

## Commit hashes

- Frozen-rule commits: `afa6c4c17e` (claims rule), `79e5a64564` (containment detectors),
  `7bb140a10e` (external-case entry points).
- Packet content cut from source-branch commit `808c93b292` (the multi-agent adapter and AgentLeak
  containment run). The commit before this confirmatory pass, which recorded that cut in
  `README.md`, is `0f9fd225b4b4698639024e3f2a0f465b3408ff86ef`.
- The frozen confirmatory cut, which adds the preregistration in `PROTOCOL.md`, this file and the
  confirmatory runners, is tagged `bricks-frozen-1.0.0-rc1` at
  `d16db7b73bc98dcba0add620221eb93a27edbee7`.

## Why the ordering holds

The rule cannot have been tuned to the suites in this pass: the suite tarballs arrived after the
last rule edit, and no rule commit exists after their arrival. The exploratory cross-validation
runs of 2026-12-26 used the same frozen rule. The confirmatory runs in `PROTOCOL.md` re-execute the
frozen rule over the released rows and recorded traces and are labelled confirmatory.
