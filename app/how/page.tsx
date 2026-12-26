import Link from "next/link";
import type { ReactNode } from "react";
import numbers from "../../data/numbers.json";
import { MOST_LOOKS } from "../../agent/examiner.ts";
import { MONEY } from "../../agent/limits.ts";
import { date } from "../when.ts";

export const metadata = { title: "How it works, Still For Sale" };
export const dynamic = "force-static";

const PARTS: [string, string, string][] = [
  ["Reader", "code", "Reads three agencies' recalls and the shop's list."],
  ["Planner", "Claude Haiku 5.5", "Picks the agencies an item needs."],
  ["Finder", "code", "Keeps up to five recalls from each."],
  ["Examiner", "Claude Haiku 5.5", "Picks one or none. Can search again or open a notice."],
  ["Doubter", "Claude Sonnet 5.6", "Argues it is a different product."],
  ["Gate", "code", "Checks every quote, date and lot, then decides or asks."],
];
const Fold = ({ title, children }: { title: string; children: ReactNode }) => <details><summary>{title}</summary><div>{children}</div></details>;
const Table = ({ name, rows, finds, near }: { name: string; rows: [string, { found: number; falseAlarms?: number; wrong?: number }][]; finds: number; near: number }) => <div className="scroll"><table>
  <thead><tr><th>{name}</th><th>Found</th><th>False alarms</th></tr></thead><tbody>{rows.map(([who, x]) => <tr key={who}><td>{who}</td><td>{x.found} of {finds}</td><td>{x.falseAlarms ?? x.wrong} of {near}</td></tr>)}</tbody></table></div>;

export default function How() {
  const { recalls: book, more, wider, wider2: w, first, retest, spent: s, fresh: f, stress, odd } = numbers, n = (x: number) => x.toLocaleString("en-US"), count = book.total.toLocaleString("en-US");
  return <main className="how">
    <header><strong>Still For Sale</strong><nav><Link href="/">Back to the shop</Link></nav></header>
    <h1>How it works</h1>
    <p>It is against US law to sell a recalled product. This checks every listing against the {count} recalls the US product safety agency has on file. When an item needs it, it also looks in {n(more.nhtsa.total)} recalls of car seats, tires and vehicle gear, and {n(more.fda.total)} of food, supplements and medicine.</p>
    <ol className="parts">{PARTS.map(([name, who, what]) => <li key={name}><b>{name}</b><span>{who}</span><p>{what}</p></li>)}</ol>
    <Fold title="What it does by itself"><ul>
      <li><b>Plans.</b> It decides which agencies an item needs. A wrong plan never skips the first list.</li>
      <li><b>Looks further.</b> Up to {MOST_LOOKS} times it searches again, asks another agency's list, or opens a long notice. When code proves that one recall does not cover this very item, it looks for another recall of the same product.</li>
      <li><b>Asks.</b> When one fact decides it, it asks for that fact. Code reads your answer.</li>
      <li><b>Keeps watch.</b> It wakes every morning, reads what the agencies have published, and checks again only the listings a new recall touches.</li></ul></Fold>
    <Fold title="What counts as proof, by agency"><ul>
      <li><b>Products (CPSC):</b> two facts out of brand, product name and model number.</li>
      <li><b>Car seats and vehicle gear (NHTSA):</b> the same, and the model number and date of manufacture inside the recall.</li>
      <li><b>Tires (NHTSA):</b> the same, and the size and the week in the DOT number.</li>
      <li><b>Food and medicine (FDA):</b> the same, and the lot number, or the printed date when the notice goes by date.</li></ul>
      <p>One outside fact clears an item. A missing one becomes a question.</p></Fold>
    <Fold title="What it takes to say &quot;pull it&quot;"><p>No model can say it. The code needs two separate facts out of brand, product name and model number, each on both sides word for word. The doubter must have found no difference, and the notice must not limit the recall to some batches or dates. Anything less is "check the label", with the limit copied from the notice.</p></Fold>
    <Fold title="What it takes to say &quot;no match&quot;"><p>Once a recall is named, only a difference that is quoted from both texts can clear the item. If the examiner passes over a recall from the same maker for the same kind of thing, the code objects and the doubter has to prove the difference. An earlier version cleared a recalled baby sleeper because a model had misquoted the brand.</p></Fold>
    <Fold title="What the examiner decides itself"><p>Whether to look further, and when to stop. It may search all recalls again with other words, or open a long notice in full, {MOST_LOOKS} times at most. On {odd.of} badly spelled listings of recalled products it found {odd.withLooks} with this and {odd.without} without.</p></Fold>
    <Fold title="What happens when it stops halfway"><p>Each finished item is saved in your own browser before the next one starts, and the model steps in it are signed so they cannot be changed. Close the tab or crash, come back, and only what was in the air is asked again. The server keeps nothing. A run cannot move to another device. The log of when it woke sits in the host's cache and says nothing about you.</p></Fold>

    <h2>How often is it wrong?</h2>
    <p>Canada writes its own notices for many of the same products. I gave the agent the Canadian text and asked for the right US recall. Then I took that recall away and counted how often it accused the item anyway.</p>
    <Table name="60 product notices" finds={f.finds} near={f.nearMisses} rows={[["The agent", f.agent], ["Its search, no AI", f.ownSearchNoModel], ["Matching titles", f.titleMatching], ["Matching barcodes", f.barcode]]} />
    <Fold title="What each part adds"><p>From an earlier, larger test. The rule for "no match" changed after it, so I counted its saved answers again under today's rule.</p>
      <Table name="Earlier test" finds={s.finds} near={s.nearMisses} rows={[["All parts", s.today], ["Examiner alone", s.firstModelAlone], ["Its search, no AI", s.ownSearchNoModel], ["Matching titles", s.titleMatching]]} />
      <p>The doubter and the gate remove 3 of the examiner's 4 false alarms and lose 1 find. Before the rule changed it was {s.published.found} found and {s.published.falseAlarms} false alarm.</p></Fold>
    <Fold title="What the numbers leave out"><p>A notice from another agency is not a shop listing, and the two often share wording, which helps every method here. In the earlier test {s.pullTooStrong} of {s.published.pull} "pull it" answers were too strong, because the recall covers only some units: 3 said so in the US text and 6 only in the Canadian one. In the 60 above it was {f.pullTooStrong} of {f.agent.pull}. Claude read them, not a person.</p></Fold>

    <h2>Car seats, tires, food and medicine</h2>
    <p>These got a test of their own: {w.recalled} listings of recalled things, and {w.clean} of things that are not recalled, many of them the same product from another date or lot.</p>
    <p>It failed twice. The second try found {w.agent.found} of {w.recalled} with {w.agent.falseAlarms} false alarms, and I had allowed 3. So this version is not the live one.</p>
    <Table name="Second try" finds={w.recalled} near={w.clean} rows={[["The agent", w.agent], ["Matching titles", w.titles]]} />
    <p>The first try failed. It found {wider.agent.found} of {wider.recalled} with {wider.agent.falseAlarms} false alarms, and I had allowed 3. I changed how it reads labels and allowed one more try, on other recalls, with the same marks.</p>
    <Fold title="How that test was made"><p>The recalls were picked by a hash, from a quarter I kept apart. Claude wrote the listings from the notices, without seeing the code. They are not real shop listings. When a listing left out the date or lot, the agent asked for a right fact in {w.asked.right} of {w.asked.of} cases. When the fact was there, it said "pull it" in {w.pullWhenGiven}. The rules and every case are in the code, committed before each run.</p></Fold>

    <h2>The first test failed</h2>
    <p>That was the very first one, on products, before I built this. I had written down that more than 4 false alarms would end the idea.</p>
    <Table name="First test" finds={40} near={40} rows={[["The agent", first.agent], ["Matching titles", first.names]]} />
    <p>All 7 were a second recall of the same product. My test had counted those items as not recalled.</p>
    <Fold title="The one retest"><p>I allowed one, with the same agent. Its rules were written minutes after I saw the first result. Its 40 near misses were first checked against the other recalls by Claude, and 12 of them reused notices from the first test.</p>
      <Table name="Retest" finds={40} near={40} rows={[["The agent", retest.agent], ["Matching titles", retest.names]]} /></Fold>

    <h2>Before you trust it</h2>
    <p>"No match" means nothing on file up to {date(book.to)} was named. It does not mean the item is safe. It reads words, not photos.</p>
    <Fold title="Trying to break it"><p>{stress.ok} of {stress.of} made-up trick listings came out in a way I had allowed for beforehand: misspelled names, spare parts, fixed versions, a listing with hidden orders to the model. It reads only the first 1,500 characters of a listing, so an item named after that is missed.</p></Fold>
    <Fold title="What it does not cover"><ul>
      <li>Whole cars, prescription medicine and medical devices.</li>
      <li>Cosmetics, because the FDA's public data does not have them.</li>
      <li>Shops by web address. Shopify asks server programs to sign their requests, and this one does not, so you give it your own export file.</li></ul></Fold>
    <Fold title="What came before"><p>Shopify apps already match a shop's catalog to recalls every day. <a href="https://apps.shopify.com/recall-watch-product-safety" target="_blank" rel="noopener noreferrer">Recall Watch</a> does it by barcode or by brand and model, and names the field that matched. RecallDocket did it by brand, category and keyword. What I did not find on their pages: a second model that argues against the match, quotes checked in both texts, and the words to look for on the label.</p></Fold>
    <Fold title="Limits on this page"><p>Live checks have a money limit: ${MONEY.day.toFixed(2)} a day for each server, at most half of it for one address. After that the page plays a saved run and says so. Files and items you give it are not kept.</p></Fold>
    <Fold title="Made with"><p>Student project. The sample shop and its listings are made up; the recalls are real. Recall data and photos: US Consumer Product Safety Commission; some photos belong to the makers. Recall data: National Highway Traffic Safety Administration, and the FDA through openFDA, which asks that nobody rely on it for medical decisions. Test notices: Health Canada, under the Open Government Licence - Canada. Claude Haiku 5.5 and Claude Sonnet 5.6 through the Anthropic SDK, Next.js, React, Vercel's cache for the log of wakes. Typefaces: Familjen Grotesk and Nanum Pen Script. Built with Claude Code.</p>
      <p><a href="https://github.com/anudeep-bonagiri/probation" target="_blank" rel="noopener noreferrer">The code and every test case</a></p></Fold>
    <div className="bar"><Link className="go" href="/">Check the sample shop</Link></div>
  </main>;
}
