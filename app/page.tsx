import { recallBook } from "../agent/book.ts";
import { sampleProducts } from "../agent/sample.ts";
import { toListings } from "../agent/shop.ts";
import { Board } from "./board.tsx";
import { live } from "./server.ts";
import numbers from "../data/numbers.json";

export const dynamic = "force-dynamic";
const HERO = { item: "7002", recall: "23088" };

export default function Page() {
  const { recalls, finder, from, to } = recallBook(), shop = toListings(sampleProducts()), whole = (p?: string) => p?.replace(/\.00$/, "") ?? "";
  const r = finder.byId(HERO.recall)!, l = shop.find((x) => x.id === HERO.item)!;
  return <Board listings={shop.map(({ id, title, price }) => ({ id, title, price: whole(price) }))} book={{ total: recalls.length, from, to, more: [{ source: "nhtsa", total: numbers.more.nhtsa.total }, { source: "fda", total: numbers.more.fda.total }] }} live={live()} hero={{ title: "Rock 'n Play sleeper", price: whole(l.price), listed: l.listed!, recalled: r.date, photo: r.photo!, alt: r.photoCaption || r.name }} />;
}
