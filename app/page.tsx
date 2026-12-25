import { recallBook } from "../agent/book.ts";
import { sampleProducts } from "../agent/sample.ts";
import { toListings } from "../agent/shop.ts";
import { Board } from "./board.tsx";
import { liveStore } from "./server.ts";

export const dynamic = "force-dynamic";
const HERO = { item: "7002", recall: "23088" };

export default function Page() {
  const { recalls } = recallBook(), listings = toListings(sampleProducts()).map(({ id, title, price }) => ({ id, title, price: price?.replace(/\.00$/, "") ?? "" }));
  const r = recalls.find((x) => x.id === HERO.recall)!, l = toListings(sampleProducts()).find((x) => x.id === HERO.item)!;
  return <Board listings={listings} recalls={recalls.length} live={!!liveStore()} hero={{ title: "Rock 'n Play sleeper", price: l.price!.replace(/\.00$/, ""), listed: l.listed!, recalled: r.date, photo: r.photo!, alt: r.photoCaption || r.name }} />;
}
