// Once a day: read the newest recalls and check the sample shop against them. Only what changed is asked again.
// Safe to call by anyone: the day's record is written once, and a second call just reads it back.
import { allowance } from "../../../agent/limits.ts";
import { Finder } from "../../../agent/finder.ts";
import { claude } from "../../../agent/model.ts";
import { pullRecalls } from "../../../agent/recalls.ts";
import { Runner } from "../../../agent/runner.ts";
import { recallBook, sampleProducts } from "../../../agent/sample.ts";
import { toListings } from "../../../agent/shop.ts";
import { limits, liveStore, no } from "../../server.ts";
export const runtime = "nodejs"; export const maxDuration = 120; export const dynamic = "force-dynamic";

export async function GET() {
  const store = await liveStore()?.catch(() => undefined); if (!store) return no("Live checks are off right now.", 503);
  const today = new Date().toISOString().slice(0, 10), name = `nightly/${today}`;
  const had = (await store.read(name)) as object | undefined; if (had) return Response.json(had);
  if (!(await store.create(`nightly/${today}.turn`, { at: Date.now() }))) return no("Today's check is running.", 409);
  const { recalls } = recallBook(), known = new Set(recalls.map((r) => r.id));
  const since = new Date(Date.now() - 45 * 86_400_000).toISOString().slice(0, 10), fresh = (await pullRecalls(since)).recalls.filter((r) => !known.has(r.id));
  const calls = 40; if (!(await limits(store).book(calls))) return no("Today's live checks are used up.", 429);
  let asked = 0; const model = claude(20_000);
  const out = await new Runner({ store, finder: new Finder([...recalls, ...fresh]), space: "nightly/items", mayAsk: allowance(calls), turnMs: 25_000, model: (a) => { asked++; return model(a); } }).run(toListings(sampleProducts()));
  const record = { day: today, newRecalls: fresh.map((r) => ({ id: r.id, name: r.name, date: r.date })), checked: out.length, askedAgain: asked, flagged: out.filter((c) => c.verdict.answer !== "none").map((c) => ({ title: c.listing.title, answer: c.verdict.answer, recall: c.verdict.recallId })) };
  await store.create(name, record);
  return Response.json(record);
}
