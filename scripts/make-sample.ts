// Writes data/sample-shop.json: a made-up shop in the same shape a real Shopify shop answers with.
// Every listing is invented. Some describe products that really are recalled, some are close to one, most are ordinary.
import { writeFileSync } from "node:fs";

type Row = [title: string, vendor: string, price: string, listed: string, body: string, sku?: string];
const rows: Row[] = [
  ["Wooden stacking blocks, 30 pieces", "", "14.00", "2026-12-02", "Beech blocks in a cotton bag. A few small dents."],
  ["Fisher-Price Rock 'n Play sleeper", "Fisher-Price", "35.00", "2026-12-20", "Gray fabric, folds flat. Clean, from a home without pets."],
  ["Cast iron skillet, 10 inch", "", "22.00", "2026-11-28", "Seasoned and ready to use."],
  ["Bodum French press, 3-cup", "Bodum", "12.00", "2026-12-11", "Small Bodum press, 3-cup, black frame. Glass has no chips."],
  ["Ninja Foodi pressure cooker and air fryer", "Ninja", "75.00", "2026-12-18", "Model OP301, 6.5 quart, black. Comes with the rack."],
  ["Linen curtains, set of two", "", "30.00", "2026-12-05", "Off-white, 84 inches long, rod pocket."],
  ["Cipton kids bike helmet with lights", "Cipton", "18.00", "2026-12-15", "White, size small, light strip works. Label inside says CPSK300CC."],
  ["Kids' rain boots, size 11", "", "9.00", "2026-12-01", "Yellow rubber boots with handles."],
  ["IKEA LETTAN mirror", "IKEA", "25.00", "2026-12-12", "Frameless wall mirror, 23 inches wide. Hangs either way."],
  ["Table lamp with pleated shade", "", "28.00", "2026-11-30", "Brass base, bulb included."],
  ["Scotch thermal laminator TL901X", "Scotch", "20.00", "2026-12-09", "Two roller laminator, 9 inch, with ten pouches."],
  ["Kidsview baby bouncer", "Kidsview", "32.00", "2026-12-19", "Khaki seat, toy bar with animals. Folds for storage."],
  ["Enamel stockpot with lid", "", "24.00", "2026-12-03", "White with a blue rim, holds about 8 quarts."],
  ["Stanley Switchback travel mug, 16 oz", "Stanley", "15.00", "2026-12-17", "Green, steel, lid included. No leaks that we found."],
  ["Picture books, box of six", "", "12.00", "2026-12-08", "Board books and paperbacks for ages 2 to 5."],
  ["Papablic bedside sleeper", "Papablic", "85.00", "2026-12-21", "Gray, stars and moon print inside. Tag under the mattress pad reads PAPA03001AI."],
  ["Little Giant Epic ladder", "Little Giant", "95.00", "2026-12-04", "With Rapid Locks. Has the orange QC sticker on the rail above the lock."],
  ["Stanley classic vacuum bottle, 1.1 quart", "Stanley", "20.00", "2026-12-10", "Hammered green, cup lid, holds heat well."],
  ["DREO ceramic space heater with remote", "DREO", "45.00", "2026-12-22", "Black, with the remote. Label reads DR-HSH015."],
  ["Bar stool, oak", "", "40.00", "2026-11-26", "30 inch seat height. Solid, one scuff."],
  ["Bissell Steam Shot handheld steamer", "Bissell", "16.00", "2026-12-16", "With two brushes and a measuring cup."],
  ["Fisher-Price stacking rings", "Fisher-Price", "5.00", "2026-12-06", "The classic five rings on a rocking base. All rings here."],
  ["Board game, all pieces counted", "", "11.00", "2026-12-07", "For two to four players. Box corner is taped."],
  ["Nutribullet 900 blender", "Nutribullet", "38.00", "2026-12-14", "900 watt base, champagne color, two cups and an extractor blade."],
];
const products = rows.map(([title, vendor, price, listed, body, sku], i) => ({
  id: 7001 + i, title, handle: title.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, ""), vendor, product_type: "",
  body_html: `<p>${body}</p>`, published_at: `${listed}T10:00:00-06:00`, variants: [{ id: 9001 + i, title: "Default Title", price, sku: sku ?? "" }], options: [{ name: "Title", values: ["Default Title"] }], images: [],
}));
writeFileSync("data/sample-shop.json", JSON.stringify({ note: "A made-up shop. Every listing is invented. The recalls they are checked against are real.", products }, null, 1));
console.log(`${products.length} made-up listings`);
