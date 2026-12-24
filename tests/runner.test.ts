import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { mkdtempSync, readFileSync, readdirSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { Finder } from "../agent/finder.ts";
import { GiveUp, TryAgain, type Ask, type Model } from "../agent/model.ts";
import { Runner } from "../agent/runner.ts";
import { FileStore } from "../agent/store.ts";
import { fakeModel, items, recalls } from "./fake.ts";

const dir = () => mkdtempSync(join(tmpdir(), "sfs-"));
const asked = (log: string) => { try { return readFileSync(log, "utf8").trim().split("\n").filter(Boolean); } catch { return []; } };

test("kill the process halfway, start it again: finished work is never asked for twice", async () => {
  const root = dir(), log = join(root, "asked.log"), run = () => spawn(process.execPath, ["tests/worker.ts", join(root, "state"), log], { stdio: ["ignore", "pipe", "inherit"] });
  const first = run(); let done = 0;
  await new Promise<void>((ok) => { first.stdout.on("data", (b) => { done += (String(b).match(/done/g) ?? []).length; if (done >= 9) first.kill("SIGKILL"); }); first.on("exit", (code, sig) => { assert.equal(sig, "SIGKILL"); ok(); }); });
  const before = asked(log), saved = new Set(records(join(root, "state")).filter((f) => /\/(examined|doubted)-[0-9a-f]+\.json$/.test(f)));
  assert.ok(before.length > 0 && saved.size < items.length * 2, "it must really have been stopped halfway");
  const second = run(); let out = ""; second.stdout.on("data", (b) => (out += b));
  assert.equal(await new Promise((ok) => second.on("exit", ok)), 0);
  const after = asked(log), counts = new Map<string, number>(); for (const a of after) counts.set(a, (counts.get(a) ?? 0) + 1);
  const twice = [...counts].filter(([, n]) => n > 1).map(([k]) => k);
  assert.equal(counts.size, items.length * 2, "every step was asked for");
  assert.ok(twice.length <= 4, `only the ${4} calls in the air at the kill may repeat, got ${twice.length}`);
  assert.equal(records(join(root, "state")).filter((f) => /\/(examined|doubted)-[0-9a-f]+\.json$/.test(f)).length, items.length * 2, "one saved record per step");
  assert.equal((out.match(/done/g) ?? []).length, items.length);
  // A third run asks nothing at all: this is also the nightly re-check when nothing changed.
  const third = run(); assert.equal(await new Promise((ok) => third.on("exit", ok)), 0);
  assert.equal(asked(log).length, after.length);
  rmSync(root, { recursive: true });
});
const records = (d: string): string[] => readdirSync(d, { recursive: true, encoding: "utf8" }).map((f) => "/" + f).filter((f) => f.endsWith(".json"));

const make = (model: Model, o = {}) => { const root = dir(); return { root, store: new FileStore(root), runner: (extra = {}) => new Runner({ store: new FileStore(root), finder: new Finder(recalls), model, space: "shop", backoffMs: 1, turnMs: 300, ...o, ...extra }) }; };

test("two workers on one shop at once share the work and pay once", async () => {
  let n = 0; const base = fakeModel(); const model = (async (a: Ask) => { n++; await new Promise((r) => setTimeout(r, 15)); return base(a); }) as Model;
  const m = make(model, { turnMs: 5000 }), [a, b] = await Promise.all([m.runner().run(items), m.runner().run(items)]);
  assert.equal(n, items.length * 2); assert.deepEqual(a.map((x) => x.verdict), b.map((x) => x.verdict));
});
test("a model that fails twice is tried a third time, and every turn is on record", async () => {
  let n = 0; const base = fakeModel(); const m = make((async (a: Ask) => { if (a.role === "examiner" && n++ < 2) throw new TryAgain("overloaded"); return base(a); }) as Model);
  const c = await m.runner().check(items[0]);
  assert.equal(c.verdict.answer, "pull"); assert.equal(c.steps.find((s) => s.step === "examined")!.turn, 3);
  assert.equal(records(m.root).filter((f) => f.includes(".failed")).length, 2);
});
test("three failures hand the item to a person, and the rest of the shop still finishes", async () => {
  const base = fakeModel(); const m = make((async (a: Ask) => { if ((a.input as any).listing.title === items[1].title) throw new TryAgain("overloaded"); return base(a); }) as Model);
  const out = await m.runner().run(items);
  assert.equal(out[1].verdict.answer, "person"); assert.equal(out.filter((c) => c.verdict.answer === "pull").length, items.length - 1);
  // The next night it gets new turns.
  const again = await new Runner({ store: m.store, finder: new Finder(recalls), model: base, space: "shop", round: "tomorrow" }).check(items[1]);
  assert.equal(again.verdict.answer, "pull");
});
test("a doubter that cannot be reached means check the label, never pull it", async () => {
  const base = fakeModel(); const m = make((async (a: Ask) => { if (a.role === "doubter") throw new TryAgain("down"); return base(a); }) as Model);
  assert.equal((await m.runner().check(items[0])).verdict.answer, "check");
});
test("a spending cap stops paid calls at once and is not retried", async () => {
  let n = 0; const base = fakeModel(); const m = make((async (a: Ask) => { n++; return base(a); }) as Model, { atOnce: 1, mayAsk: () => { if (n >= 4) throw new GiveUp("the daily limit is reached"); } });
  const out = await m.runner().run(items);
  assert.equal(n, 4); assert.ok(out.slice(3).every((c) => c.verdict.answer === "person" && /daily limit/.test(c.verdict.rule)));
});
test("change the listing and only that listing is asked again", async () => {
  let n = 0; const base = fakeModel(); const m = make((async (a: Ask) => { n++; return base(a); }) as Model);
  await m.runner().run(items); const first = n;
  await m.runner().run(items.map((l, i) => (i === 2 ? { ...l, text: l.text + " Price cut." } : l)));
  assert.equal(n - first, 2);
});
test("a listing that resembles nothing costs nothing", async () => {
  const m = make((async () => { throw new Error("should not be asked"); }) as Model);
  assert.equal((await m.runner().check({ id: "x", title: "Linen tablecloth", brand: "", text: "Plain weave.", codes: [] })).verdict.answer, "none");
});
