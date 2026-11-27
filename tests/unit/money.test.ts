import { test } from "node:test";
import assert from "node:assert/strict";
import { centsToDecimal, isValidMoneyInput, parseMoney } from "@/lib/money";

test("parseMoney converts decimal strings to exact cents", () => {
  assert.equal(parseMoney("0.01"), 1n);
  assert.equal(parseMoney("125.5"), 12550n);
  assert.equal(parseMoney("125.50"), 12550n);
  assert.equal(parseMoney(" 1000 "), 100000n);
  // 0.1 + 0.2 style float errors are impossible: input never passes through a float.
  assert.equal(parseMoney("0.30"), 30n);
});

test("parseMoney rejects anything that is not a plain non-negative amount", () => {
  for (const bad of ["", "-1", "1.234", "1e5", "abc", "1,000", ".5", "12.", "NaN"]) {
    assert.equal(isValidMoneyInput(bad), false, bad);
    assert.throws(() => parseMoney(bad), bad);
  }
});

test("centsToDecimal round-trips", () => {
  assert.equal(centsToDecimal(12550n), "125.50");
  assert.equal(centsToDecimal(5), "0.05");
  assert.equal(centsToDecimal(-250n), "-2.50");
  assert.equal(parseMoney(centsToDecimal(987654321n)), 987654321n);
});
