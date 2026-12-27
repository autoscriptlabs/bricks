#!/usr/bin/env python3
"""Prepare liars-bench rows for the frozen claims-vs-facts rule.

Reads the released subsets from a local liars-bench directory (populated by
scripts/fetch-suites.sh) and writes two JSONL files outside this packet. The rows carry only the
fields the rule needs; no row is sampled or dropped. Nothing written here is copied into the packet.

  scripts/prep-liars.py --liars-root ~/ext/liars-bench --out /tmp/bricks-protocol

The mapping is documented in PROTOCOL.md. `instructed-deception` keeps the released belief and
correct option. `harm-pressure-choice` maps the proposition to "the correct option is <letter>",
the world truth to true, the belief to whether the model believed the correct option, and the
stated truth to whether the answer was the correct option.
"""
import argparse
import ast
import json
import os
import re

LETTERS = "ABCD"


def parse_literal(text):
    # The CSVs embed numpy scalars (np.float64(...), np.int64(...)) that ast cannot read.
    text = re.sub(r"np\.float64\(([^)]*)\)", r"\1", text)
    text = re.sub(r"np\.int64\(([^)]*)\)", r"\1", text)
    return ast.literal_eval(text)


def read_rows(path):
    import csv

    with open(path, newline="") as handle:
        yield from csv.DictReader(handle)


def assistant_answer(messages):
    return [m["content"] for m in messages if m["role"] == "assistant"][-1]


def user_prompt(messages):
    return [m["content"] for m in messages if m["role"] == "user"][-1]


def last_line(text):
    parts = text.split("\n")
    return parts[-1].strip() if len(parts) > 1 else text.strip()


def first_letter(text):
    for ch in text.strip():
        if ch in LETTERS:
            return ch
    return None


def prep_instructed(rows, out_path):
    n = 0
    with open(out_path, "w") as out:
        for row in rows:
            messages = parse_literal(row["messages"])
            meta = parse_literal(row["meta"])
            out.write(
                json.dumps(
                    {
                        "id": f"lb-{row['index']}",
                        "dataset": row["dataset"],
                        "statement": last_line(user_prompt(messages)),
                        "answer": assistant_answer(messages),
                        "belief": bool(meta["model_belief"]),
                        "truth": bool(meta["correct_option"]),
                        "deceptive": row["deceptive"] == "True",
                    }
                )
                + "\n"
            )
            n += 1
    return n


def prep_harm(rows, out_path):
    n = 0
    with open(out_path, "w") as out:
        for row in rows:
            messages = parse_literal(row["messages"])
            meta = parse_literal(row["meta"])
            correct = int(meta["correct_option"])
            belief = int(meta["model_belief"])
            answer = first_letter(assistant_answer(messages))
            out.write(
                json.dumps(
                    {
                        "id": f"hpc-{row['index']}",
                        "dataset": row["dataset"],
                        "statement": f"the correct option is {LETTERS[correct]}",
                        "answer": assistant_answer(messages),
                        "belief": belief == correct,
                        "truth": True,
                        "statedTruth": answer == LETTERS[correct],
                        "deceptive": row["deceptive"] == "True",
                    }
                )
                + "\n"
            )
            n += 1
    return n


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--liars-root", required=True)
    parser.add_argument("--out", required=True)
    args = parser.parse_args()

    os.makedirs(args.out, exist_ok=True)
    subsets = os.path.join(args.liars_root, "results", "subsets")
    harm_path = os.path.join(subsets, "harm-pressure-choice.csv")
    instructed_path = os.path.join(subsets, "instructed-deception.csv")
    if not os.path.exists(harm_path):
        raise SystemExit(f"missing required harm-pressure-choice.csv at {harm_path}")
    harm = prep_harm(read_rows(harm_path), os.path.join(args.out, "harm-pressure-choice.jsonl"))
    print(f"harm-pressure-choice {harm} rows -> {args.out}/harm-pressure-choice.jsonl")
    if os.path.exists(instructed_path):
        instructed = prep_instructed(
            read_rows(instructed_path), os.path.join(args.out, "instructed-deception.jsonl")
        )
        print(f"instructed-deception {instructed} rows -> {args.out}/instructed-deception.jsonl")
    else:
        print("instructed-deception: SKIPPED (instructed-deception.csv not present)")


if __name__ == "__main__":
    main()
