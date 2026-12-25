import assert from "node:assert/strict";
import { test } from "node:test";
import { Purse } from "../agent/limits.ts";
import { GiveUp, type Ask, type Model } from "../agent/model.ts";

const free = (async (a: Ask) => { await new Promise((r) => setTimeout(r, 5)); return { data: {}, model: a.model, ms: 5, tokensIn: 0, tokensOut: 0, usd: 0.004 }; }) as Model;
const ask = { role: "doubter", model: "m", effort: "low", system: "", input: {}, schema: {} } as Ask;

test("200 calls at the same moment cannot spend more than the day's money", async () => {
  const purse = new Purse({ day: 0.5, address: 0.5, hold: 0.01 }); let made = 0;
  const out = await Promise.allSettled(Array.from({ length: 200 }, () => purse.pay("1.2.3.4", async (a) => { made++; return free(a); })(ask)));
  assert.equal(made, 50, "each call holds a cent before it starts, so 50 fit in half a dollar");
  assert.ok(out.filter((r) => r.status === "rejected").every((r: any) => r.reason instanceof GiveUp));
  assert.ok(Math.abs(purse.spent() - 0.2) < 1e-9, "after the calls only what they cost is kept");
});
test("one address gets its share, and a new browser name does not buy more", async () => {
  const purse = new Purse({ day: 1, address: 0.02, hold: 0.01 }), pay = () => purse.pay("1.2.3.4", async (a) => ({ ...(await free(a)), usd: 0.01 }))(ask);
  await pay(); await pay(); await assert.rejects(pay, GiveUp);
  assert.equal(purse.room("1.2.3.4", 0.01), false); assert.equal(purse.room("5.6.7.8", 0.01), true);
});
test("a call that fails gives its hold back", async () => {
  const purse = new Purse({ day: 0.01, address: 0.01, hold: 0.01 });
  await assert.rejects(purse.pay("a", async () => { throw new Error("down"); })(ask)); assert.equal(purse.room("a", 0.01), true);
});
test("tries that cost nothing are counted too", () => {
  const purse = new Purse({ day: 1, address: 1, hold: 0.01, tries: 3 }); assert.deepEqual([1, 2, 3, 4].map(() => purse.tryOnce("a")), [true, true, true, false]);
});
