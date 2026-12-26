"use client";
import { useRef, useState, type FormEvent } from "react";
import type { Book } from "./board.tsx";
import type { Told } from "../agent/types.ts";
import { start } from "./run.ts";
import { Dialog, Sheet } from "./sheet.tsx";
import type { Shown } from "./shown.ts";

/** Check one typed item, or the file a shop owner exports from their own shop. Only shown when live checks are on. */
export function Other({ book, onClose }: { book: Book; onClose: () => void }) {
  const [what, setWhat] = useState<"item" | "list">("item"), [busy, setBusy] = useState(false), [why, setWhy] = useState(""), [open, setOpen] = useState<Shown>();
  const [shop, setShop] = useState<{ read: number; looked: number; notLooked: number; items: Shown[] }>();
  // The typed item, the steps already paid for and what was read off the label, so an answer needs no new models.
  const typed = useRef<{ visit: string; title: string; text: string; saved: unknown[]; told: Told } | undefined>(undefined);
  const askItem = async () => { const res = await fetch("/api/item", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(typed.current) }), got = await res.json(); if (res.ok) typed.current!.saved.push(...(got.saved ?? [])); return { ok: res.ok, got }; };
  const tell = async (told: Told) => { typed.current!.told = { ...typed.current!.told, ...told }; const { ok, got } = await askItem(); if (!ok) throw new Error(got.why); setOpen(got.item); };
  const send = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault(); if (busy) return; const form = new FormData(e.currentTarget); setBusy(true); setWhy(""); setShop(undefined);
    try {
      const file = form.get("file"); if (file instanceof File && file.size > 2_000_000) { setWhy("That file is over 2 MB. Export fewer products."); return; }
      if (!(file instanceof File)) typed.current = { visit: start().visit, title: String(form.get("title")), text: String(form.get("text") ?? ""), saved: [], told: {} };
      const res = file instanceof File ? await fetch("/api/list", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ file: await file.text() }) }).then(async (r) => ({ ok: r.ok, got: await r.json() })) : await askItem();
      if (!res.ok) setWhy(res.got.why ?? "That did not work. Try again."); else if (what === "item") setOpen(res.got.item); else setShop(res.got);
    } catch { setWhy("That did not work. Try again."); } finally { setBusy(false); }
  };
  const tab = (w: "item" | "list", t: string) => <button type="button" role="tab" aria-selected={what === w} onClick={() => { setWhat(w); setWhy(""); setShop(undefined); }}>{t}</button>;
  return <>
    <Dialog label="Check your own item" onClose={onClose}>
      <div className="tabs" role="tablist">{tab("item", "One item")}{tab("list", "Your shop's list")}</div>
      <form onSubmit={send} key={what}>
        {what === "item" ? <>
          <label>What is it?<input name="title" required maxLength={200} placeholder="Brand and name" autoComplete="off" /></label>
          <label>What does the listing or label say?<textarea name="text" maxLength={1500} rows={3} placeholder="Color, size, model, lot or date" /></label>
        </> : <>
          <label>Your product export<input name="file" type="file" accept=".csv,.json,text/csv,application/json" required /></label>
          <p className="fine">The CSV that Shopify's Export button makes, or any CSV with a title column. Up to 250 items. The file is not kept. <a href={`/api/list`} download="made-up-shop.csv">Get a made-up one to try</a></p>
        </>}
        <button className="go" disabled={busy}>{busy ? "Checking" : "Check it"}</button>
      </form>
      <div aria-live="polite">
        {why && <p className="why">{why}</p>}
        {shop && <><p className="why">{shop.items.length ? `${shop.items.length} of ${shop.read} look like a recalled product. Check the label.` : `Read ${shop.read} listings. None looks like one of the ${(book.total + book.more.reduce((a, m) => a + m.total, 0)).toLocaleString("en-US")} US recalls on file.`}{shop.notLooked > 0 && ` ${shop.notLooked} weaker matches were not looked at.`}</p>
          <ul className="found">{shop.items.map((x) => <li key={x.id}><button onClick={() => setOpen(x)}>{x.title}</button></li>)}</ul></>}
      </div>
    </Dialog>
    {open && <Sheet item={open} book={book} from={what === "item" ? "What you typed" : "The listing"} onTell={what === "item" ? tell : undefined} onClose={() => setOpen(undefined)} />}
  </>;
}
