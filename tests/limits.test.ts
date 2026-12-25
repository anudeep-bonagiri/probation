import assert from "node:assert/strict";
import { test } from "node:test";
import { allowance, Limits, LIMITS } from "../agent/limits.ts";
import { MemoryStore } from "../agent/store.ts";

test("a visitor gets a fixed number of tries a day, and another visitor is not affected", async () => {
  const l = new Limits(new MemoryStore(), "secret");
  for (let i = 0; i < LIMITS.itemsPerVisitor; i++) assert.equal(await l.visitor("1.2.3.4", "item", LIMITS.itemsPerVisitor), true);
  assert.equal(await l.visitor("1.2.3.4", "item", LIMITS.itemsPerVisitor), false);
  assert.equal(await l.visitor("5.6.7.8", "item", LIMITS.itemsPerVisitor), true);
});
test("the day's paid calls run out for everybody together", async () => {
  const l = new Limits(new MemoryStore(), "secret"); let booked = 0;
  while (await l.book(40)) booked += 40;
  assert.ok(booked <= LIMITS.callsPerDay && booked + 40 > LIMITS.callsPerDay); assert.equal(await l.book(40), false);
});
test("no address is stored in the open", async () => {
  const s = new MemoryStore(); await new Limits(s, "secret").visitor("1.2.3.4", "item", 3);
  assert.ok(![...(s as any).kept.keys()].some((k: string) => k.includes("1.2.3.4")));
});
test("a run cannot go past the calls it was given", () => { const a = allowance(2); a(""); a(""); assert.throws(() => a("")); });
