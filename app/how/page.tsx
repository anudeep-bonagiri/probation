import numbers from "../../data/numbers.json";
import { LIMITS } from "../../agent/limits.ts";

export const metadata = { title: "How it works, Still For Sale" };
export const dynamic = "force-static";

const PARTS: [string, string, string][] = [
  ["Reader", "code", "Turns the government feed and the shop's list into short records."],
  ["Finder", "code", "Searches all recalls and keeps up to five that look alike. Most listings cost nothing or next to nothing here."],
  ["Examiner", "Claude Haiku 5.5", "Picks one of the five or none, and quotes the words that match."],
  ["Doubter", "Claude Sonnet 5.6", "Sees only the listing and that recall, and argues it is a different product."],
  ["Gate", "code", "Throws out any quote that is not really in the text, then decides."],
];

export default function How() {
  const { first, second, final: f, stress } = numbers, pct = (a: number, b: number) => `${a} of ${b}`;
  return <main className="how">
    <header><strong>Still For Sale</strong><nav><a href="/">Back to the shop</a></nav></header>
    <h1>How it works</h1>
    <p>It is against US law to sell a recalled product. This agent reads every recall the US Consumer Product Safety Commission has published since 2023 and checks a shop's listings against them.</p>
    <ol className="parts">{PARTS.map(([name, who, what]) => <li key={name}><b>{name}</b><span>{who}</span><p>{what}</p></li>)}</ol>
    <p><b>The runner</b> moves every listing through these steps and saves each one the moment it is done. A saved step is never changed, and its name is a hash of what went into it. So a run that is stopped or crashes picks up where it was, and a nightly check pays only for what changed.</p>

    <h2>What it takes to say "pull it"</h2>
    <p>No model can say it. The code needs two separate matching facts out of brand, product name and model number, each found word for word on both sides. The doubter must have found no difference, and the recall must not be limited to some batches or dates. Anything less is "check the label", with the words to look for copied from the recall.</p>

    <h2>How often is it wrong?</h2>
    <p>Canada publishes its own notices for many of the same products. I hid the link between the two and asked for the right US recall out of 1,625. Then I took the right one away and counted how often it accused the item anyway.</p>
    <div className="scroll"><table><thead><tr><th>Final test, run once</th><th>Right recall found</th><th>False alarms</th></tr></thead><tbody>
      <tr><td>The agent</td><td>{pct(f.agent.found, f.finds)}</td><td>{pct(f.agent.falseAlarms, f.nearMisses)}</td></tr>
      <tr><td>Matching names</td><td>{pct(f.nameMatching.found, f.finds)}</td><td>{pct(f.nameMatching.falseAlarms, f.nearMisses)}</td></tr>
      <tr><td>Matching barcodes</td><td>{pct(f.barcode.found, f.finds)}</td><td>{pct(f.barcode.falseAlarms, f.nearMisses)}</td></tr>
    </tbody></table></div>
    <p>A notice from another agency is not a shop listing, and the two often share wording, which helps name matching. Of the {f.finds} it said "pull it" to {f.agent.pullOnFinds} and "check the label" to {f.agent.checkOnFinds}. I read all {f.agent.pullOnFinds}: {f.agent.pullTooStrong} were too strong, because the recall covers only some serial numbers or years. Of those, 2 were a wording my rule missed, now added, and 4 were limits only the Canadian notice mentions.</p>

    <h2>The first test failed</h2>
    <p>Before building this I wrote down what would end the idea: fewer than 32 of 40 found, or more than 4 of 40 wrong accusations. The first run failed.</p>
    <div className="scroll"><table><thead><tr><th>First test, failed</th><th>Found, of 40</th><th>Wrong accusations, of 40</th></tr></thead><tbody>
      <tr><td>The agent</td><td>{first.agent.found}</td><td>{first.agent.wrong}</td></tr><tr><td>Matching names, best cut-off</td><td>{first.names.found}</td><td>{first.names.wrong}</td></tr></tbody></table></div>
    <p>All 7 were a second US recall of the same product, like a cooler recalled in February and again in May. The test had treated those items as not recalled. I allowed one retest with the same agent and 40 new cases, each checked by hand first.</p>
    <div className="scroll"><table><thead><tr><th>Second test, passed</th><th>Found, of 40</th><th>Wrong accusations, of 40</th></tr></thead><tbody>
      <tr><td>The agent</td><td>{second.agent.found}</td><td>{second.agent.wrong}</td></tr><tr><td>Matching names, cut-off fixed before</td><td>{second.names.found}</td><td>{second.names.wrong}</td></tr></tbody></table></div>

    <h2>Trying to break it</h2>
    <p>{stress.ok} of {stress.of} made-up trick listings came out the way I had written down first: misspelled names, spare parts, fixed versions, a listing with hidden orders to the model. It reads only the first 1,500 characters of a listing, so an item named after that is missed.</p>

    <h2>What it does not do</h2>
    <ul>
      <li>It reads words, not photos.</li>
      <li>It covers recalls since January 2023 by this one agency. Food, drugs and cars are recalled by others.</li>
      <li>It does not read a shop by its web address. Shopify asks server programs to sign their requests, and this one does not, so you give it your own export file.</li>
      <li>"No match" does not mean an item is safe.</li>
    </ul>

    <h2>Limits on this page</h2>
    <p>Each visitor gets {LIMITS.sampleRunsPerVisitor} sample runs, {LIMITS.itemsPerVisitor} typed items and {LIMITS.listsPerVisitor} lists a day, and everyone together shares {LIMITS.callsPerDay} model calls. After that the page plays a saved run and says so. Files you drop in are not kept. Typed items are kept without your name or address.</p>

    <h2>Made with</h2>
    <p>Student project. The sample shop and its listings are made up; the recalls are real. Recall data and photos: US Consumer Product Safety Commission; some photos belong to the makers. Test notices: Health Canada, under the Open Government Licence - Canada. Claude Haiku 5.5 and Claude Sonnet 5.6 through the Anthropic SDK, Next.js, React, Supabase Storage. Typefaces: Familjen Grotesk and Nanum Pen Script. Built with Claude Code.</p>
    <p><a href="https://github.com/anudeep-bonagiri/probation" target="_blank" rel="noopener noreferrer">The code and every test case</a></p>
  </main>;
}
