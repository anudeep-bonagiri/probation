import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { BARS, MIN_FORWARD_CASES, fingerprint, ladder, type RungState, type ShadowCase } from "../gate/gate";
import { PINNED_MODEL, PROMPT, TOOLS } from "../agent/config";

export const dynamic = "force-dynamic";

function readJson<T>(name: string): T | null {
  const path = join(process.cwd(), "data", name);
  return existsSync(path) ? (JSON.parse(readFileSync(path, "utf8")) as T) : null;
}

type Summary = {
  issues: number;
  closed_by_a_person: number;
  with_a_label_from_a_person: number;
  label_events_by_bots: number;
  distinct_labels: number;
  most_common_label: string | null;
  issues_with_most_common_label: number;
  closed_as_duplicate: number;
  duplicate_target_from_github_field: number;
  duplicate_target_from_comment: number;
  duplicate_both_sources: number;
  duplicate_sources_agree: number;
  asked_for_details: number;
};
type HumanFile = {
  repo: string;
  pulled_at: string;
  summary: Summary;
  issues: { number: number; title: string; labels: string[]; closed_as_duplicate: boolean; duplicate_of: number[]; asked_for_details: boolean }[];
};

const NAMES = {
  add_label: "Add a label",
  ask_for_details: "Ask for details",
  close_as_duplicate: "Close as a duplicate of a named issue",
} as const;
const RUNGS = { watch: "Watch only", propose: "Propose", act: "Act alone" } as const;

function Row({ r }: { r: RungState }) {
  const bar = BARS[r.action];
  return (
    <tr>
      <th scope="row">
        {NAMES[r.action]}
        <small>{bar.why}</small>
      </th>
      <td>
        <span className={"rung " + r.rung}>{RUNGS[r.rung]}</span>
      </td>
      <td>
        {r.fit.matches} of {r.fit.n}
        <small>
          later issues: {r.forward.matches} of {r.forward.n}
        </small>
      </td>
      <td>{r.fit.n ? r.lower.toFixed(2) : "none yet"}</td>
      <td>
        {bar.propose} to propose
        <small>{bar.act} to act alone</small>
      </td>
    </tr>
  );
}

export default function Page() {
  const human = readJson<HumanFile>("human_record.json");
  const cases = readJson<ShadowCase[]>("cases.json") ?? [];
  const fp = fingerprint({ model: PINNED_MODEL, prompt: PROMPT, tools: TOOLS });
  const rungs = ladder(cases, fp);
  const claude = Boolean(process.env.ANTHROPIC_API_KEY);
  const sandbox = Boolean(process.env.GITHUB_TOKEN && process.env.SANDBOX_REPO);
  const store = Boolean(process.env.SUPABASE_URL && process.env.SUPABASE_SERVICE_ROLE_KEY);
  const s = human?.summary;
  const examples = human ? [...human.issues].reverse().slice(0, 12) : [];

  return (
    <main>
      <h1>Probation</h1>
      <p className="lead">
        An issue triage agent that starts with no powers. It earns each one by matching what the maintainers of a repo
        really did, and loses them all when its model, prompt or tools change.
      </p>

      {!claude && (
        <p className="notice">
          Claude is not connected. No API key is set, so the agent has not run on any issue. Every count on its side is
          zero and every rung is at watch only. Nothing on this page is made up.
        </p>
      )}

      <h2>What the agent may do today</h2>
      <table>
        <thead>
          <tr>
            <th>Action</th>
            <th>Rung</th>
            <th>Matched the maintainers</th>
            <th>Lower bound</th>
            <th>Bar</th>
          </tr>
        </thead>
        <tbody>
          {rungs.map((r) => (
            <Row key={r.action} r={r} />
          ))}
        </tbody>
      </table>
      <p className="fine">
        A match means both of two runs made the same call with the same arguments, and a maintainer did exactly that on
        the public record. The lower bound is a 95 percent Wilson bound on the match rate, so a small sample cannot
        clear a bar by luck. To act alone a rung must also hold on at least {MIN_FORWARD_CASES} later issues the agent
        never saw. The model's own confidence is never read.
      </p>

      <h2>Try it</h2>
      <div className="buttons">
        <button disabled>Send a test issue</button>
        <button disabled>Change the prompt</button>
      </div>
      <p className="fine">
        Both buttons are off. Claude: {claude ? "connected" : "not connected"}. Sandbox repo:{" "}
        {sandbox ? "connected" : "not connected"}. Case store: {store ? "connected" : "not connected"}.
      </p>

      <h2>Fingerprint</h2>
      <p className="fine">
        Model <code>{PINNED_MODEL}</code>, prompt and tool schema hash to <code>{fp.slice(0, 16)}</code>. Counts are
        kept under this hash only. {cases.length} cases stored, {cases.filter((c) => c.fingerprint === fp).length} under
        this hash.
      </p>

      <h2>The human record</h2>
      {s && human ? (
        <>
          <p>
            {s.issues} closed issues from{" "}
            <a href={`https://github.com/${human.repo}/issues?q=is%3Aissue+is%3Aclosed`}>{human.repo}</a>, pulled{" "}
            {human.pulled_at.slice(0, 10)}. This is what the agent will be scored against.
          </p>
          <ul>
            <li>
              {s.closed_by_a_person} of {s.issues} were closed by a person. The rest were closed by a bot and are not
              scored.
            </li>
            <li>
              {s.with_a_label_from_a_person} have at least one label added by a person, from {s.distinct_labels}{" "}
              different labels. Bots added a label {s.label_events_by_bots} times.
            </li>
            <li>
              The bar to beat: always guessing the most common label, <code>{s.most_common_label}</code>, is right on{" "}
              {s.issues_with_most_common_label} of {s.issues}.
            </li>
            <li>
              {s.closed_as_duplicate} were closed by a person as a duplicate. GitHub names the target issue for{" "}
              {s.duplicate_target_from_github_field} of them. The closer's comment names one for{" "}
              {s.duplicate_target_from_comment}, and where both exist they agree on {s.duplicate_sources_agree} of{" "}
              {s.duplicate_both_sources}.
            </li>
            <li>
              A maintainer asked the reporter for details on {s.asked_for_details}, by a fixed written rule over labels
              and comments.
            </li>
          </ul>
          <table>
            <thead>
              <tr>
                <th>Issue</th>
                <th>What a maintainer did</th>
                <th>What the agent would have done</th>
              </tr>
            </thead>
            <tbody>
              {examples.map((i) => (
                <tr key={i.number}>
                  <td>
                    <a href={`https://github.com/${human.repo}/issues/${i.number}`}>#{i.number}</a>
                    <small>{i.title}</small>
                  </td>
                  <td>
                    {i.labels.length ? i.labels.join(", ") : "no label from a person"}
                    {i.closed_as_duplicate && (
                      <small>closed as a duplicate{i.duplicate_of.length ? ` of #${i.duplicate_of.join(", #")}` : ""}</small>
                    )}
                    {i.asked_for_details && <small>asked for details</small>}
                  </td>
                  <td className="muted">not connected</td>
                </tr>
              ))}
            </tbody>
          </table>
          <p className="fine">The 12 newest of the {s.issues}. Each number links to the real issue.</p>
        </>
      ) : (
        <p className="notice">No human record on disk. Run python3 scripts/replay.py with a GitHub token.</p>
      )}
    </main>
  );
}
