// Checks one listing of the sample shop for one visitor. The browser asks for the listings one by one, brings back the signed
// steps it already has for that listing, and gets the new ones. So a run can be cut anywhere and goes on where it was.
import { desk } from "../../../agent/book.ts";
import { after } from "../../../agent/news.ts";
import { Runner } from "../../../agent/runner.ts";
import { sampleProducts, takeDown } from "../../../agent/sample.ts";
import { CarriedStore } from "../../../agent/seal.ts";
import { toListings } from "../../../agent/shop.ts";
import { begin, no, paidModel, purse, readTold, secret, show, visitId, who, yes } from "../../server.ts";
export const runtime = "nodejs"; export const maxDuration = 60; export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  const b = await begin(req, 120_000); if ("stop" in b) return b.stop;
  const visit = visitId(b.body?.visit), listing = toListings(sampleProducts()).find((l) => l.id === String(b.body?.id ?? ""));
  if (!visit || !listing) return no("That is not in the sample shop.");
  if (!purse().room(who(req), 0.02)) return no("Today's live checks are used up.", 429, { off: true });
  // "before" asks what the answer was on the morning of a day, when that day's recalls and later ones were not out yet.
  const before = typeof b.body.before === "string" && /^2026-\d\d-\d\d$/.test(b.body.before) ? b.body.before as string : undefined;
  const store = new CarriedStore(visit, b.body.saved, secret());
  const c = await new Runner({ store, finder: desk("cpsc"), desk, hide: before ? after(before) : undefined, model: paidModel(who(req)), space: "items", turnMs: 25_000 }).check(listing, readTold(b.body.told));
  if (c.verdict.answer === "pull" && !before) await takeDown(store, c);
  return yes({ item: show(c), saved: store.fresh() });
}
