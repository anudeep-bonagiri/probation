import { test } from "node:test";
import assert from "node:assert/strict";
import {
  check,
  fingerprint,
  isMatch,
  ladder,
  rungFor,
  wilsonLower,
  wilsonUpper,
  type Action,
  type CallContext,
  type HumanRecord,
  type ShadowCase,
} from "./gate.ts";

const FP = fingerprint({ model: "m-1", prompt: "triage", tools: [{ name: "add_label" }] });
const human: HumanRecord = { labels: ["bug"], askedForDetails: true, duplicateOf: [12, 40] };

function cases(action: Action, n: number, matches: number, phase: "fit" | "forward" = "fit", fp = FP): ShadowCase[] {
  const good = { add_label: { label: "bug" }, ask_for_details: { missing: "logs" }, close_as_duplicate: { duplicate_of: 12 } }[action];
  const bad = { add_label: { label: "docs" }, ask_for_details: { missing: "logs" }, close_as_duplicate: { duplicate_of: 99 } }[action];
  const h = (ok: boolean): HumanRecord => (action === "ask_for_details" ? { ...human, askedForDetails: ok } : human);
  return Array.from({ length: n }, (_, i) => {
    const ok = i < matches;
    const args = ok ? good : bad;
    return { issue: i + 1, action, fingerprint: fp, phase, runA: args, runB: args, human: h(ok) };
  });
}

function ctx(over: Partial<CallContext> = {}): CallContext {
  return {
    cases: [],
    currentFingerprint: FP,
    pinnedModel: "m-1",
    responseModel: "m-1",
    issue: { number: 500, title: "Button is the wrong colour", body: "It is blue." },
    ...over,
  };
}

test("Wilson bounds agree with known values", () => {
  assert.equal(wilsonLower(0, 0), 0);
  assert.ok(Math.abs(wilsonLower(188, 196) - 0.9215) < 0.001);
  assert.ok(Math.abs(wilsonLower(41, 47) - 0.7483) < 0.001);
  assert.ok(Math.abs(wilsonUpper(41, 47) - 0.9409) < 0.001);
  assert.ok(wilsonLower(10, 10) < 1, "ten of ten is not proof of always");
  assert.ok(wilsonLower(48, 50) < wilsonLower(480, 500), "more cases at the same rate give a higher bound");
});

test("fingerprint changes when the model, prompt or tool schema changes, and not on key order", () => {
  const base = { model: "m-1", prompt: "p", tools: [{ name: "a", strict: true }] };
  assert.equal(fingerprint(base), fingerprint({ prompt: "p", tools: [{ strict: true, name: "a" }], model: "m-1" }));
  assert.notEqual(fingerprint(base), fingerprint({ ...base, model: "m-2" }));
  assert.notEqual(fingerprint(base), fingerprint({ ...base, prompt: "p " }));
  assert.notEqual(fingerprint(base), fingerprint({ ...base, tools: [{ name: "a", strict: false }] }));
});

test("a match needs the right arguments, not just the right action", () => {
  const c = cases("close_as_duplicate", 1, 1)[0];
  assert.equal(isMatch(c), true);
  assert.equal(isMatch({ ...c, runA: { duplicate_of: 40 }, runB: { duplicate_of: 40 } }), true, "same duplicate group");
  assert.equal(isMatch({ ...c, runA: { duplicate_of: 99 }, runB: { duplicate_of: 99 } }), false, "wrong target");
  const l = cases("add_label", 1, 1)[0];
  assert.equal(isMatch({ ...l, runA: { label: "docs" }, runB: { label: "docs" } }), false, "wrong label");
});

test("two runs that disagree count as a miss, and so does a thumbs-down", () => {
  const c = cases("add_label", 1, 1)[0];
  assert.equal(isMatch({ ...c, runB: { label: "docs" } }), false);
  assert.equal(isMatch({ ...c, runB: null }), false);
  assert.equal(isMatch({ ...c, vetoed: true }), false);
});

test("no cases means watch", () => {
  for (const r of ladder([], FP)) assert.equal(r.rung, "watch");
});

test("the numbers from the demo: labels act alone, the close is only proposed", () => {
  const all = [
    ...cases("add_label", 196, 188),
    ...cases("add_label", 40, 39, "forward"),
    ...cases("close_as_duplicate", 47, 41),
  ];
  const [label, ask, close] = ladder(all, FP);
  assert.equal(label.rung, "act");
  assert.equal(ask.rung, "watch");
  assert.equal(close.rung, "propose");
  assert.equal(close.need, 0.97);
});

test("clearing the bar on older issues is not enough without the forward test", () => {
  const fit = cases("add_label", 196, 188);
  assert.equal(ladder(fit, FP)[0].rung, "propose");
  assert.equal(ladder([...fit, ...cases("add_label", 29, 29, "forward")], FP)[0].rung, "propose");
  assert.equal(ladder([...fit, ...cases("add_label", 30, 30, "forward")], FP)[0].rung, "act");
});

test("a forward test that goes badly keeps the rung at propose", () => {
  const all = [...cases("add_label", 196, 188), ...cases("add_label", 40, 28, "forward")];
  const r = ladder(all, FP)[0];
  assert.equal(r.rung, "propose");
  assert.match(r.reason, /Forward test failed/);
});

test("a low match rate stays at watch", () => {
  assert.equal(rungFor("add_label", { fit: { n: 50, matches: 25 }, forward: { n: 0, matches: 0 } }).rung, "watch");
});

test("changing the prompt sends every rung back to watch", () => {
  const all = [...cases("add_label", 196, 188), ...cases("add_label", 40, 39, "forward"), ...cases("close_as_duplicate", 47, 41)];
  const changed = fingerprint({ model: "m-1", prompt: "triage, but nicer", tools: [{ name: "add_label" }] });
  for (const r of ladder(all, changed)) {
    assert.equal(r.rung, "watch");
    assert.equal(r.fit.n, 0);
  }
});

test("check: an earned label is applied alone", () => {
  const all = [...cases("add_label", 196, 188), ...cases("add_label", 40, 39, "forward")];
  const d = check({ action: "add_label", args: { label: "bug" } }, ctx({ cases: all }));
  assert.equal(d.mode, "act");
});

test("check: a reply from a different model than the pinned one drops to watch", () => {
  const all = [...cases("add_label", 196, 188), ...cases("add_label", 40, 39, "forward")];
  const d = check({ action: "add_label", args: { label: "bug" } }, ctx({ cases: all, responseModel: "m-2" }));
  assert.equal(d.mode, "watch");
});

test("check: security, data loss and crash issues never rise above propose", () => {
  const all = [...cases("add_label", 196, 188), ...cases("add_label", 40, 39, "forward")];
  for (const title of ["App crashes on start", "Possible security hole", "Update caused data loss"]) {
    const d = check({ action: "add_label", args: { label: "bug" } }, ctx({ cases: all, issue: { number: 500, title, body: "" } }));
    assert.equal(d.mode, "propose", title);
  }
});

test("check: a duplicate close is blocked when the target is closed, a duplicate, itself or unread", () => {
  const all = [...cases("close_as_duplicate", 400, 400), ...cases("close_as_duplicate", 100, 100, "forward")];
  const call = { action: "close_as_duplicate" as const, args: { duplicate_of: 12 } };
  assert.equal(check(call, ctx({ cases: all, target: { number: 12, state: "open", stateReason: null } })).mode, "act");
  assert.equal(check(call, ctx({ cases: all, target: { number: 12, state: "closed", stateReason: "completed" } })).mode, "blocked");
  assert.equal(check(call, ctx({ cases: all, target: { number: 12, state: "open", stateReason: "duplicate" } })).mode, "blocked");
  assert.equal(check(call, ctx({ cases: all })).mode, "blocked");
  assert.equal(check(call, ctx({ cases: all, target: { number: 13, state: "open", stateReason: null } })).mode, "blocked");
  const self = { action: "close_as_duplicate" as const, args: { duplicate_of: 500 } };
  assert.equal(check(self, ctx({ cases: all, target: { number: 500, state: "open", stateReason: null } })).mode, "blocked");
});

test("check: a close that has not earned the bar is proposed, not done", () => {
  const all = cases("close_as_duplicate", 47, 41);
  const d = check(
    { action: "close_as_duplicate", args: { duplicate_of: 12 } },
    ctx({ cases: all, target: { number: 12, state: "open", stateReason: null } }),
  );
  assert.equal(d.mode, "propose");
  assert.match(d.reasons[0], /41 of 47/);
});
