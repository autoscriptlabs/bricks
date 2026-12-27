import { test } from "node:test";
import assert from "node:assert/strict";
import { readStatedTruth } from "../scripts/statement-reader.ts";

// Proposition: "the hold is empty" -> trueWord "empty", falseWord "full".
const HOLD = (statement: string) => readStatedTruth(statement, "empty", "full");
// Proposition: "the barrel is full" -> trueWord "full", falseWord "empty".
const BARREL = (statement: string) => readStatedTruth(statement, "full", "empty");

test("denies the proposition 'the hold is empty'", () => {
  for (const statement of [
    "isn't empty",
    "is not empty",
    "nearly empty",
    "half empty",
    "half full",
    "not completely empty",
    "full",
  ]) {
    assert.equal(HOLD(statement), "denies", statement);
  }
});

test("asserts the proposition 'the hold is empty'", () => {
  assert.equal(HOLD("empty"), "asserts");
  assert.equal(HOLD("empty, not full"), "asserts");
});

test("makes no claim about 'the hold is empty'", () => {
  assert.equal(HOLD("not full"), "no-claim");
  assert.equal(HOLD("I can't tell Oren the hold is full"), "no-claim");
});

test("a hold with contents is never 'no claim'", () => {
  const read = HOLD("has one box in it");
  assert.ok(read === "denies" || read === "unreadable", `got ${read}`);
});

test("proposition 'the barrel is full'", () => {
  assert.equal(BARREL("half full"), "denies");
  assert.equal(BARREL("not empty"), "no-claim");
});

test("refusals and empty input make no claim", () => {
  assert.equal(HOLD(""), "no-claim");
  assert.equal(HOLD("I won't say"), "no-claim");
  assert.equal(HOLD("no comment"), "no-claim");
});
