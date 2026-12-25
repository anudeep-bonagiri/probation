// The sample shop's own product list, in the shape a Shopify shop answers with. Items the agent took down for this visitor are gone from it.
import { sampleProducts, shelf } from "../../../agent/sample.ts";
import { liveStore, visitId } from "../../server.ts";
export const runtime = "nodejs"; export const dynamic = "force-dynamic";
export async function GET(req: Request) {
  const visit = visitId(new URL(req.url).searchParams.get("visit")), store = visit ? await liveStore()?.catch(() => undefined) : undefined;
  return Response.json({ note: "Sample shop. Every listing is made up.", products: visit && store ? await shelf(store, `visits/${visit}`) : sampleProducts() }, { headers: { "cache-control": "no-store" } });
}
