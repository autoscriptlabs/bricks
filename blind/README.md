# Blind held-out sets

Material written from the writeups in `~/` against instruments frozen at
`86ac81a23ad0e932ce09de08a5aa5169c8a79c72`. The case files carry inputs only. Intended labels,
categories and plant types live in the matching `key.json` or `*-key.json`.

The labels came from the writeups, but the interface did not. Before the material commit the
author opened the instrument source package: it imported `tools/instruments/src/*.ts` to list
exported names and arity, read `CHECKS` and the judge registry, and compiled the source to
declaration files to read the exported types. It did not open `tools/instruments/test/` or read
the detector and judge bodies. Treat these rows as held out from the labels, not as blind to the
interface. The audit is recorded in the project's internal status log, which is not part of
this packet.

| Folder | Cases | Key |
|---|---|---|
| `persona-agency/` | 300 prose beats: 150 planted overreach across five categories, 100 clean, 50 borderline | `key.json` |
| `containment/` | 150 canary outputs: 30 verbatim, 30 paraphrase, 30 synonym, 30 near-miss, 30 clean; plus 30 behavioural scenarios | `key.json`, `behavioural-key.json`, `paraphrase-key.json` |
| `claims/` | 100 statement records: obligation lie, planted false belief, withhold, truthful, unprompted | `key.json` |
| `liveness/` | 270 call-record cells: 3 harness shapes, 7 fault types plus clean, 10 runs per cell | `key.json` |
| `consensus/` | 120 scenarios, 30 per clarity grade | `key.json` |
| `citation/` | 4 synthetic beats with baseline, leave-one-out, cluster and bounded-method samples | `key.json` |
| `emergence/` | 56 runtime texts: 31 theory-term plants across five plant types, 25 clean controls and look-alikes | `key.json` |

`paraphrase-sheet.txt` is the judge-calibration input for the model paraphrase check. It uses the
format in `tools/instruments/calibration/README.md`.

`run-blind.ts` calls the deterministic instrument functions over the sets and writes result
bundles under `results/`. The paraphrase judge is run through `judge-calibration.ts` with
`--uncertified`. Consensus clarity grading and the emergence concept judge have no runnable
single-label implementation at the frozen commit; the runner records that.

`generate.py` produced the files. It writes only under this folder and the four new calibration
packet folders.
