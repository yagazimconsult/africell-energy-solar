"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Loader2, Plus, Trash2 } from "lucide-react";
import { useInv } from "@/components/inventory/InventoryShell";
import { Alert, Card, ErrorBox, Field, Loading, PageHeader, btnGhost, btnSun, inputCls } from "@/components/inventory/ui";
import { inv } from "@/lib/inventory/client";
import { errorMessage, useQuery } from "@/lib/inventory/hooks";
import { fetchProducts } from "@/lib/inventory/queries";
import { localToIso, nowLocal, productTitle } from "@/lib/inventory/format";

interface Line {
  product_id: string;
  qty: string;
}

export default function NewShipmentPage() {
  const { can } = useInv();
  const router = useRouter();
  const { data: products, error, loading, reload } = useQuery(fetchProducts, "products");
  const [f, setF] = useState({ waybill_no: "", truck_plate: "", driver_name: "", driver_phone: "", left_lagos_at: nowLocal(), lagos_notes: "" });
  const [lines, setLines] = useState<Line[]>([{ product_id: "", qty: "" }]);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  if (!can.registerShipment) return <Alert tone="warn" title="Not available for your role">Only the Lagos branch or an administrator can register a shipment.</Alert>;
  if (loading && !products) return <Loading />;
  if (error || !products) return <ErrorBox message={error ?? "No data"} onRetry={reload} />;

  const active = products.filter((p) => p.active);
  const set = (k: keyof typeof f, v: string) => setF((s) => ({ ...s, [k]: v }));
  const setLine = (i: number, patch: Partial<Line>) => setLines((ls) => ls.map((l, idx) => (idx === i ? { ...l, ...patch } : l)));

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setErr(null);
    const items = lines.filter((l) => l.product_id || l.qty);
    if (items.length === 0 || items.some((l) => !l.product_id || !(Number(l.qty) > 0))) {
      setErr("Choose a product and a quantity for every line.");
      return;
    }
    const ids = items.map((l) => l.product_id);
    if (new Set(ids).size !== ids.length) {
      setErr("A product appears twice. Combine the quantities into one line.");
      return;
    }
    setBusy(true);
    try {
      const { data, error: rpcErr } = await inv().rpc("inv_create_shipment", {
        p: { ...f, left_lagos_at: localToIso(f.left_lagos_at), items: items.map((l) => ({ product_id: l.product_id, qty_sent: Number(l.qty) })) },
      });
      if (rpcErr) throw new Error(rpcErr.message);
      router.push(`/inventory/shipments/${data as string}`);
    } catch (e) {
      setErr(errorMessage(e));
      setBusy(false);
    }
  }

  return (
    <>
      <PageHeader back={{ href: "/inventory/shipments", label: "All shipments" }} title="Register a shipment" subtitle="Enter this when a truck leaves Lagos. Aba sees it straight away and records its arrival, offloading and condition." />
      <form onSubmit={submit} className="space-y-6">
        <Card title="Truck and departure">
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Date and time the truck left Lagos"><input type="datetime-local" required className={inputCls} value={f.left_lagos_at} onChange={(e) => set("left_lagos_at", e.target.value)} /></Field>
            <Field label="Waybill / container number"><input className={inputCls} value={f.waybill_no} onChange={(e) => set("waybill_no", e.target.value)} /></Field>
            <Field label="Truck plate number"><input className={`${inputCls} uppercase`} value={f.truck_plate} onChange={(e) => set("truck_plate", e.target.value)} /></Field>
            <Field label="Driver name"><input className={inputCls} value={f.driver_name} onChange={(e) => set("driver_name", e.target.value)} /></Field>
            <Field label="Driver phone"><input className={inputCls} type="tel" value={f.driver_phone} onChange={(e) => set("driver_phone", e.target.value)} /></Field>
            <Field label="Notes for Aba (optional)"><input className={inputCls} value={f.lagos_notes} onChange={(e) => set("lagos_notes", e.target.value)} /></Field>
          </div>
        </Card>

        <Card title="What is on the truck" action={<button type="button" className="inline-flex items-center gap-1.5 text-sm font-semibold text-brand" onClick={() => setLines((l) => [...l, { product_id: "", qty: "" }])}><Plus className="size-4" /> Add item</button>}>
          {active.length === 0 && (
            <div className="mb-4"><Alert tone="warn" title="No products yet">Add products first on the <Link className="font-semibold underline" href="/inventory/products">Products page</Link>, so they can be listed here.</Alert></div>
          )}
          <div className="space-y-3">
            {lines.map((l, i) => (
              <div key={i} className="grid gap-3 sm:grid-cols-[1fr_140px_auto]">
                <select className={inputCls} value={l.product_id} onChange={(e) => setLine(i, { product_id: e.target.value })} aria-label="Product">
                  <option value="">Choose product…</option>
                  {active.map((p) => <option key={p.id} value={p.id}>{productTitle(p)}</option>)}
                </select>
                <input className={inputCls} type="number" min={1} step={1} placeholder="Quantity" value={l.qty} onChange={(e) => setLine(i, { qty: e.target.value })} aria-label="Quantity" />
                <button type="button" aria-label="Remove line" disabled={lines.length === 1} onClick={() => setLines((ls) => ls.filter((_, idx) => idx !== i))} className="grid size-11 place-items-center rounded-xl border border-slate-200 text-slate-500 hover:bg-slate-50 disabled:opacity-40">
                  <Trash2 className="size-4" />
                </button>
              </div>
            ))}
          </div>
        </Card>

        {err && <Alert tone="bad">{err}</Alert>}
        <div className="flex flex-wrap gap-3">
          <button className={btnSun} disabled={busy}>{busy && <Loader2 className="size-4 animate-spin" />} Register shipment</button>
          <Link href="/inventory/shipments" className={btnGhost}>Cancel</Link>
        </div>
      </form>
    </>
  );
}
