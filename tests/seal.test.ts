import assert from "node:assert/strict";
import { test } from "node:test";
import { CarriedStore, open, seal } from "../agent/seal.ts";
import { Finder } from "../agent/finder.ts";
import type { Ask, Model } from "../agent/model.ts";
import { Runner } from "../agent/runner.ts";
import { fakeModel, items, recalls } from "./fake.ts";

test("a record the browser changed, renamed, or took from another run is thrown away", () => {
  const good = seal("run1", "items/a/examined-1", { value: 1 }, "secret");
  assert.equal(open("run1", [good], "secret").length, 1);
  for (const bad of [{ ...good, value: { value: 2 } }, { ...good, name: "items/b/examined-1" }, { ...good, sig: "00" }, { ...good, sig: undefined }, null, 7, {}]) assert.equal(open("run1", [bad], "secret").length, 0);
  assert.equal(open("run2", [good], "secret").length, 0); assert.equal(open("run1", [good], "other").length, 0);
  assert.equal(open("run1", "nope", "secret").length, 0); assert.ok(open("run1", Array.from({ length: 500 }, () => good), "secret").length <= 40);
});
test("a step carried back by the browser is not asked again", async () => {
  let asked: string[] = []; const base = fakeModel(); let down = true;
  const model = (async (a: Ask) => { asked.push(a.role); if (a.role === "doubter" && down) throw new Error("the server died here"); return base(a); }) as Model;
  const go = async (carried: any[]) => { const store = new CarriedStore("run1", carried, "secret"); const c = await new Runner({ store, finder: new Finder(recalls), model, space: "items", backoffMs: 1 }).check(items[0]); return { c, fresh: store.fresh() }; };
  const first = await go([]); assert.equal(first.c.verdict.answer, "check", "never pull or clear on half an answer"); assert.deepEqual(asked, ["examiner", "doubter"]);
  down = false; asked = []; const second = await go(first.fresh);
  assert.deepEqual(asked, ["doubter"]); assert.equal(second.c.verdict.answer, "pull");
});
