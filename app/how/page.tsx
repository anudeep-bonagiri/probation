import Link from "next/link";
import type { ReactNode } from "react";
import numbers from "../../data/numbers.json";
import { LIMITS } from "../../agent/limits.ts";

export const metadata = { title: "How it works, Still For Sale" };
export const dynamic = "force-static";

const PARTS: [string, string, string][] = [
  ["Reader", "code", "Reads the recalls and the shop's list."],
  ["Finder", "code", "Keeps up to five recalls that look alike."],
  ["Examiner", "Claude Haiku 5.5", "Picks one or none, and quotes what matches."],
  ["Doubter", "Claude Sonnet 5.6", "Argues it is a different product."],
  ["Gate", "code", "Drops any quote that is not real, then decides."],
];
const Fold = ({ title, children }: { title: string; children: ReactNode }) => <details><summary>{title}</summary><div>{children}</div></details>;

export default function How() {
  const { first, second, final: f, stress } = numbers, pct = (a: number, b: number) => `${a} of ${b}`;
  return <main className="how">
    <header><strong>Still For Sale</strong><nav><Link href="/">Back to the shop</Link></nav></header>
    <h1>How it works</h1>
    <p>It is against US law to sell a recalled product. This checks a shop's listings against every US consumer product recall since 2023.</p>
    <ol className="parts">{PARTS.map(([name, who, what]) => <li key={name}><b>{name}</b><span>{who}</span><p>{what}</p></li>)}</ol>
    <Fold title="What it takes to say &quot;pull it&quot;"><p>No model can say it. The code needs two separate matching facts out of brand, product name and model number, each found word for word on both sides. The doubter must have found no difference, and the recall must not be limited to some batches or dates. Anything less is "check the label", with the words to look for copied from the recall.</p></Fold>
    <Fold title="What happens when it stops halfway"><p>Every step is saved the moment it is done and is never changed. Its name is a hash of what went into it. So a run that is stopped or crashes picks up where it was, two runs at once share the work, and a nightly check pays only for what changed. A step that fails gets three tries, then the item goes to a person.</p></Fold>

    <h2>How often is it wrong?</h2>
    <p>Canada writes its own notices for many of the same products. I gave each one to the agent and asked for the right US recall. Then I took that recall away and counted how often it accused the item anyway.</p>
    <div className="scroll"><table><thead><tr><th>Final test</th><th>Found</th><th>False alarms</th></tr></thead><tbody>
      <tr><td>The agent</td><td>{pct(f.agent.found, f.finds)}</td><td>{pct(f.agent.falseAlarms, f.nearMisses)}</td></tr>
      <tr><td>Matching names</td><td>{pct(f.nameMatching.found, f.finds)}</td><td>{pct(f.nameMatching.falseAlarms, f.nearMisses)}</td></tr>
      <tr><td>Matching barcodes</td><td>{pct(f.barcode.found, f.finds)}</td><td>{pct(f.barcode.falseAlarms, f.nearMisses)}</td></tr>
    </tbody></table></div>
    <Fold title="What the numbers leave out"><p>A notice from another agency is not a shop listing, and the two often share wording, which helps name matching. Of the {f.finds} the agent said "pull it" to {f.agent.pullOnFinds} and "check the label" to {f.agent.checkOnFinds}. I read all {f.agent.pullOnFinds}: {f.agent.pullTooStrong} were too strong, because the recall covers only some serial numbers or years. Of those, 2 were a wording my rule missed, now added, and 4 were limits only the Canadian notice mentions. Name matching used one cut-off, picked on the first test.</p></Fold>

    <h2>The first test failed</h2>
    <p>I had written down that more than 4 false alarms would end the idea.</p>
    <div className="scroll"><table><thead><tr><th>First test</th><th>Found</th><th>False alarms</th></tr></thead><tbody>
      <tr><td>The agent</td><td>{pct(first.agent.found, 40)}</td><td>{pct(first.agent.wrong, 40)}</td></tr><tr><td>Matching names</td><td>{pct(first.names.found, 40)}</td><td>{pct(first.names.wrong, 40)}</td></tr></tbody></table></div>
    <p>All 7 were a second recall of the same product, like a cooler recalled in February and again in May. My test had counted those items as not recalled. I allowed one retest with the same agent and 40 new cases, checked by hand first.</p>
    <div className="scroll"><table><thead><tr><th>Second test</th><th>Found</th><th>False alarms</th></tr></thead><tbody>
      <tr><td>The agent</td><td>{pct(second.agent.found, 40)}</td><td>{pct(second.agent.wrong, 40)}</td></tr><tr><td>Matching names</td><td>{pct(second.names.found, 40)}</td><td>{pct(second.names.wrong, 40)}</td></tr></tbody></table></div>

    <h2>Before you trust it</h2>
    <p>"No match" does not mean an item is safe. It reads words, not photos.</p>
    <Fold title="Trying to break it"><p>{stress.ok} of {stress.of} made-up trick listings came out in a way I had allowed for beforehand: misspelled names, spare parts, fixed versions, a listing with hidden orders to the model. It reads only the first 1,500 characters of a listing, so an item named after that is missed.</p></Fold>
    <Fold title="What it does not cover"><ul>
      <li>Recalls before January 2023, and food, drugs and cars, which other agencies recall.</li>
      <li>Shops by web address. Shopify asks server programs to sign their requests, and this one does not, so you give it your own export file.</li></ul></Fold>
    <Fold title="Limits on this page"><p>Each visitor gets {LIMITS.sampleRunsPerVisitor} sample runs, {LIMITS.itemsPerVisitor} typed items and {LIMITS.listsPerVisitor} lists a day, and everyone together shares {LIMITS.callsPerDay} model calls. After that the page plays a saved run and says so. Files you drop in are not kept. Typed items are kept without your name or address.</p></Fold>
    <Fold title="Made with"><p>Student project. The sample shop and its listings are made up; the recalls are real. Recall data and photos: US Consumer Product Safety Commission; some photos belong to the makers. Test notices: Health Canada, under the Open Government Licence - Canada. Claude Haiku 5.5 and Claude Sonnet 5.6 through the Anthropic SDK, Next.js, React, Supabase Storage. Typefaces: Familjen Grotesk and Nanum Pen Script. Built with Claude Code.</p>
      <p><a href="https://github.com/anudeep-bonagiri/probation" target="_blank" rel="noopener noreferrer">The code and every test case</a></p></Fold>
    <div className="bar"><Link className="go" href="/">Check the sample shop</Link></div>
  </main>;
}
