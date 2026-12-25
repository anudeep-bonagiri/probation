// The sample shop's own product list, in the shape a Shopify shop answers with, without the items the agent took down.
// The take-downs are the signed records the visitor's browser carries. Nobody can take an item down by naming it.
import { sampleProducts, shelf } from "../../../agent/sample.ts";
import { CarriedStore } from "../../../agent/seal.ts";
import { begin, no, secret, visitId, yes } from "../../server.ts";
export const runtime = "nodejs"; export const dynamic = "force-dynamic";
export const GET = () => yes({ note: "Sample shop. Every listing is made up.", products: sampleProducts() });
export async function POST(req: Request) {
  const b = await begin(req, 60_000); if ("stop" in b) return b.stop;
  const visit = visitId(b.body?.visit); if (!visit) return no("That is not a visit.");
  return yes({ products: await shelf(new CarriedStore(visit, b.body.saved, secret())) });
}
