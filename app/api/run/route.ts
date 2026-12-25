// Checks the sample shop for one visitor and streams each result. Calling it again with the same visit picks up where it stopped.
import { LIMITS } from "../../../agent/limits.ts";
import { claude, type Model } from "../../../agent/model.ts";
import { runSample, sampleProducts } from "../../../agent/sample.ts";
import { lines, limits, liveStore, no, sameSite, savedRun, show, smallJson, visitId, who } from "../../server.ts";

export const runtime = "nodejs"; export const maxDuration = 120; export const dynamic = "force-dynamic";
const BOOKED = 40;

export async function POST(req: Request) {
  if (!sameSite(req)) return no("Open the page to run a check.", 403);
  const body = await smallJson(req), visit = visitId(body?.visit);
  if (!visit) return no("That is not a visit.");
  const store = await liveStore()?.catch(() => undefined);
  if (!store) return savedRun();
  const space = `visits/${visit}`, l = limits(store);
  if (!(await store.read(`${space}/start`))) {
    if (!(await l.visitor(who(req), "sample", LIMITS.sampleRunsPerVisitor)) || !(await l.book(BOOKED))) return savedRun();
    await store.create(`${space}/start`, { at: new Date().toISOString() });
  }
  const leg = (await store.list(`${space}/legs`)).length + 1;
  await store.create(`${space}/legs/${leg}`, { at: new Date().toISOString() });
  const real = claude(20_000); let calls = 0, usd = 0;
  const model: Model = async (a) => { calls++; const r = await real<any>(a); usd += r.usd; return r; };
  return lines(async (send) => {
    const start = Date.now(); send({ t: "start", total: sampleProducts().length, leg });
    const run = await runSample({
      store, space, model, atOnce: 6,
      stop: async () => !!(await store.read(`${space}/stop-${leg}`)),
      onEvent: (e) => { if (e.step !== "decided") send({ t: "step", id: e.item, step: e.step, reused: e.reused }); },
      onDone: (c) => send({ t: "item", item: show(c) }),
    });
    send({ t: run.stopped ? "stopped" : "end", done: run.checked.length, tookDown: run.tookDown, stillThere: run.stillThere.length, calls, usd, seconds: Math.round((Date.now() - start) / 100) / 10 });
  });
}
