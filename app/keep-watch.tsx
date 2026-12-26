"use client";
import { useEffect, useRef, useState } from "react";
import type { Week } from "../agent/news.ts";
import { asOf, lastWakes, playBack, type Kept } from "./run.ts";
import type { Shown } from "./shown.ts";
import type { Wake } from "./watch.ts";
import { date } from "./when.ts";

const SAY = { pull: "pull it", check: "check the label", person: "ask a person", none: "no match" }, NAME = { cpsc: "CPSC", nhtsa: "NHTSA", fda: "FDA" };
const say = (x: Shown) => (x.ask && x.answer === "check" ? "it asks for one fact" : SAY[x.answer]);
const sum = (c: Wake["counts"]) => c.cpsc + c.nhtsa + c.fda, from = (c: Wake["counts"]) => (["cpsc", "nhtsa", "fda"] as const).filter((s) => c[s]).map((s) => `${c[s]} ${NAME[s]}`).join(", ");
const when = (iso: string) => new Date(iso).toLocaleString("en-US", { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
interface Row { date: string; counts: Wake["counts"]; changed: { id: string; title: string; was: string; now: string }[] }

/** After a run the agent keeps watch. It shows when it last woke by itself, and it can play back how the last weeks' recalls landed on this shop. */
export function Watch({ live, kept, open, total, go }: { live: boolean; kept?: Kept; open: (id: string) => void; total: number; /** Goes up by one each time the button under the shop is pressed. */ go: number }) {
  const box = useRef<HTMLElement>(null);
  const [wakes, setWakes] = useState<Wake[]>([]), [rows, setRows] = useState<Row[]>([]), [state, setState] = useState<"idle" | "busy" | "done" | "failed">("idle");
  useEffect(() => { if (live) lastWakes().then(setWakes, () => {}); }, [live]);
  const play = async () => {
    if (!kept || state === "busy") return; setState("busy"); setRows([]);
    try {
      for (const w of (await playBack()).weeks as Week[]) {
        // The same listing, asked as if it were the morning before this recall came out. The answer after it is the one from the run.
        const changed = await Promise.all(w.touched.map(async ({ listing }) => { const now = kept.done[listing], was = await asOf(listing, w.date, kept); return { id: listing, title: now.title, was: say(was), now: say(now) }; }));
        setRows((r) => [...r, { date: w.date, counts: w.counts, changed }]); await wait(changed.length ? 900 : 350);
      }
      setState("done");
    } catch { setState("failed"); }
  };
  const start = useRef(play); start.current = play;
  useEffect(() => { if (go) { box.current?.scrollIntoView({ behavior: "smooth", block: "start" }); void start.current(); } }, [go]);
  if (!live) return null;
  const w = wakes[0], days = rows.filter((r) => r.changed.length).length;
  return <section className="watch" ref={box}><h2>It keeps watch</h2>
    <p>{w ? `It last woke ${w.by === "clock" ? "by itself " : ""}on ${when(w.at)} and read what the three agencies had published. ${sum(w.counts) ? `${sum(w.counts)} recalls are newer than this book (${from(w.counts)}).` : "Nothing is newer than this book."}${!sum(w.counts) ? "" : w.touched.length ? ` ${w.touched.length === 1 ? "One touches" : `${w.touched.length} touch`} this shop:` : " None touches this shop."}${w.silent.length ? ` No answer from ${w.silent.map((s) => NAME[s]).join(" and ")}.` : ""}` : "Every morning it reads what the three agencies have published, and asks again only about listings a new recall touches."}</p>
    {w?.touched.map((t) => <p key={t.title}><b>{t.title}</b>: {say(t.item)}. {t.item.recall && <a href={t.item.recall.url} target="_blank" rel="noopener noreferrer">The recall</a>}</p>)}
    {rows.length > 0 && <ol>{rows.map((r) => <li key={r.date} className={r.changed.length ? "hit" : ""}><b>{date(r.date)}</b> <span>{from(r.counts)}{r.changed.length ? "" : ". Nothing here."}</span>
      {r.changed.map((c) => <button key={c.id} onClick={() => open(c.id)}>{c.title}: was "{c.was}", now {c.now}</button>)}</li>)}</ol>}
    {state === "done" && <p>{days} of {total} listings were asked again. The rest were left alone.</p>}{state === "failed" && <p>That stopped halfway. Try it again.</p>}
    <button className="quiet" disabled={state === "busy"} onClick={play}>{state === "busy" ? "Playing back" : rows.length ? "Play it again" : "Play back the last three weeks"}</button>
  </section>;
}
