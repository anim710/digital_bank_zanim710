import { after, beforeEach, describe, test } from "node:test";
import assert from "node:assert/strict";
import { getSettingsFor } from "@/server/services/settings";
import { makeUser, resetDb, testDb } from "../helpers";

const db = testDb();
after(() => db.$disconnect());
beforeEach(() => resetDb(db));

describe("settings visibility", () => {
  test("customers see the limits they transact under but not the fraud-alert threshold", async () => {
    const alice = await makeUser(db);
    const settings = await getSettingsFor(db, alice);
    assert.equal(typeof settings.otpThreshold, "bigint");
    assert.equal("largeTxnThreshold" in settings, false);
    assert.equal("updatedById" in settings, false);
  });

  test("back-office staff see every setting", async () => {
    for (const role of ["STAFF", "ADMIN"] as const) {
      const settings = await getSettingsFor(db, await makeUser(db, role));
      assert.ok("largeTxnThreshold" in settings && typeof settings.largeTxnThreshold === "bigint");
    }
  });
});
