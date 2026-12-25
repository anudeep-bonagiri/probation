"use client";
import { useState, type FormEvent } from "react";
import type { Book } from "./board.tsx";
import { Dialog, Sheet } from "./sheet.tsx";
import type { Shown } from "./shown.ts";

/** Check one typed item, or the file a shop owner exports from their own shop. Only shown when live checks are on. */
export function Other({ book, onClose }: { book: Book; onClose: () => void }) {
  const [what, setWhat] = useState<"item" | "list">("item"), [busy, setBusy] = useState(false), [why, setWhy] = useState(""), [open, setOpen] = useState<Shown>();
  const [shop, setShop] = useState<{ read: number; looked: number; notLooked: number; items: Shown[] }>();
  const send = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault(); if (busy) return; const form = new FormData(e.currentTarget); setBusy(true); setWhy(""); setShop(undefined);
    try {
      const file = form.get("file"); if (file instanceof File && file.size > 2_000_000) { setWhy("That file is over 2 MB. Export fewer products."); return; }
      const ask = { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(file instanceof File ? { file: await file.text() } : Object.fromEntries(form)) };
      const res = what === "item" ? await fetch("/api/item", ask) : await fetch("/api/list", ask), got = await res.json();
      if (!res.ok) setWhy(got.why ?? "That did not work. Try again."); else if (what === "item") setOpen(got.item); else setShop(got);
    } catch { setWhy("That did not work. Try again."); } finally { setBusy(false); }
  };
  const tab = (w: "item" | "list", t: string) => <button type="button" role="tab" aria-selected={what === w} onClick={() => { setWhat(w); setWhy(""); setShop(undefined); }}>{t}</button>;
  return <>
    <Dialog label="Check your own item" onClose={onClose}>
      <div className="tabs" role="tablist">{tab("item", "One item")}{tab("list", "Your shop's list")}</div>
      <form onSubmit={send} key={what}>
        {what === "item" ? <>
          <label>What is it?<input name="title" required maxLength={200} placeholder="Brand and name" autoComplete="off" /></label>
          <label>What does the listing or label say?<textarea name="text" maxLength={1500} rows={3} placeholder="Color, size, model number" /></label>
        </> : <>
          <label>Your product export<input name="file" type="file" accept=".csv,.json,text/csv,application/json" required /></label>
          <p className="fine">The CSV that Shopify's Export button makes, or any CSV with a title column. Up to 250 items. The file is not kept. <a href={`/api/list`} download="made-up-shop.csv">Get a made-up one to try</a></p>
        </>}
        <button className="go" disabled={busy}>{busy ? "Checking" : "Check it"}</button>
      </form>
      <div aria-live="polite">
        {why && <p className="why">{why}</p>}
        {shop && <><p className="why">{shop.items.length ? `${shop.items.length} of ${shop.read} look like a recalled product. Check the label.` : `Read ${shop.read} listings. None looks like one of the ${book.total.toLocaleString("en-US")} US recalls on file, from ${book.from.slice(0, 4)} on.`}{shop.notLooked > 0 && ` ${shop.notLooked} weaker matches were not looked at.`}</p>
          <ul className="found">{shop.items.map((x) => <li key={x.id}><button onClick={() => setOpen(x)}>{x.title}</button></li>)}</ul></>}
      </div>
    </Dialog>
    {open && <Sheet item={open} book={book} from={what === "item" ? "What you typed" : "The listing"} onClose={() => setOpen(undefined)} />}
  </>;
}
