"use client";

import { useMemo, useState } from "react";
import { Boxes, Download, Loader2, Search, SlidersHorizontal } from "lucide-react";
import { useInv } from "@/components/inventory/InventoryShell";
import { StockBadge } from "@/components/inventory/badges";
import { Alert, Card, Empty, ErrorBox, Field, Loading, Modal, PageHeader, Stat, Table, btnGhost, btnPrimary, inputCls, td, th } from "@/components/inventory/ui";
import { inv } from "@/lib/inventory/client";
import { errorMessage, useQuery } from "@/lib/inventory/hooks";
import { fetchStock } from "@/lib/inventory/queries";
import { downloadCsv, formatNumber, productTitle, ratingLabel } from "@/lib/inventory/format";
import { categories, categoryLabel, type Category, type StockRow, type StockStatus } from "@/lib/inventory/types";

export default function StockPage() {
  const { can } = useInv();
  const { data, error, loading, reload } = useQuery(fetchStock, "stock");
  const [q, setQ] = useState("");
  const [cat, setCat] = useState<Category | "all">("all");
  const [status, setStatus] = useState<StockStatus | "all">("all");
  const [adjusting, setAdjusting] = useState<StockRow | null>(null);

  const rows = useMemo(() => {
    const needle = q.trim().toLowerCase();
    return (data ?? []).filter((r) => r.active && (cat === "all" || r.category === cat) && (status === "all" || r.stock_status === status) && (!needle || [r.name, r.sku, r.brand].some((v) => v?.toLowerCase().includes(needle))));
  }, [data, q, cat, status]);

  if (loading && !data) return <Loading />;
  if (error || !data) return <ErrorBox message={error ?? "No data"} onRetry={reload} />;

  const active = data.filter((r) => r.active);
  const low = active.filter((r) => r.stock_status === "low").length;
  const out = active.filter((r) => r.stock_status === "out").length;

  return (
    <>
      <PageHeader
        title="Stock levels"
        subtitle="On hand = good items received from Lagos, minus items sold, plus manual corrections. Damaged items are counted separately and never sold."
        actions={<button className={btnGhost} onClick={() => downloadCsv(`stock-${new Date().toISOString().slice(0, 10)}.csv`, [["Code", "Product", "Category", "Rating", "On hand", "On the way", "Received good", "Received damaged", "Sold", "Corrections", "Reorder level", "Status"], ...rows.map((r) => [r.sku, r.name, categoryLabel[r.category], ratingLabel(r.rating_value, r.rating_unit), r.on_hand, r.incoming, r.received_good, r.received_damaged, r.sold, r.adjustments, r.reorder_level, r.stock_status])])}><Download className="size-4" /> Export CSV</button>}
      />
      <div className="mb-6 grid gap-4 sm:grid-cols-3">
        <Stat label="Products" value={active.length} />
        <Stat label="Low stock" value={low} tone={low ? "warn" : "ok"} hint="At or below reorder level" />
        <Stat label="Out of stock" value={out} tone={out ? "bad" : "ok"} />
      </div>
      <Card pad={false}>
        <div className="no-print flex flex-wrap items-center gap-3 border-b border-slate-100 px-4 py-3.5">
          <div className="relative min-w-[220px] flex-1">
            <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-slate-500" />
            <input className={`${inputCls} pl-9`} placeholder="Search products" value={q} onChange={(e) => setQ(e.target.value)} />
          </div>
          <select className={`${inputCls} w-auto`} value={cat} onChange={(e) => setCat(e.target.value as Category | "all")}>
            <option value="all">All categories</option>
            {categories.map((c) => <option key={c} value={c}>{categoryLabel[c]}</option>)}
          </select>
          <select className={`${inputCls} w-auto`} value={status} onChange={(e) => setStatus(e.target.value as StockStatus | "all")}>
            <option value="all">Any level</option>
            <option value="low">Low stock</option>
            <option value="out">Out of stock</option>
            <option value="ok">In stock</option>
          </select>
        </div>
        {rows.length === 0 ? <Empty icon={<Boxes className="size-5" />} title="Nothing to show">Add products, then receive a shipment from Lagos to build up stock.</Empty> : (
          <Table>
            <thead>
              <tr>
                <th className={th}>Product</th>
                <th className={`${th} text-right`}>On hand</th>
                <th className={`${th} text-right`}>On the way</th>
                <th className={`${th} text-right`}>Received</th>
                <th className={`${th} text-right`}>Damaged</th>
                <th className={`${th} text-right`}>Sold</th>
                <th className={`${th} text-right`}>Reorder at</th>
                <th className={th}>Status</th>
                <th className={th} />
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {rows.map((r) => (
                <tr key={r.product_id} className={r.stock_status === "out" ? "bg-red-50/40" : r.stock_status === "low" ? "bg-amber-50/40" : ""}>
                  <td className={td}><p className="font-semibold">{productTitle(r)}</p><p className="text-xs text-slate-500">{r.sku} · {categoryLabel[r.category]}</p></td>
                  <td className={`${td} text-right font-display text-base font-bold tabular-nums`}>{formatNumber(r.on_hand)}</td>
                  <td className={`${td} text-right tabular-nums text-slate-500`}>{r.incoming ? `+${formatNumber(r.incoming)}` : "—"}</td>
                  <td className={`${td} text-right tabular-nums`}>{formatNumber(r.received_good)}</td>
                  <td className={`${td} text-right tabular-nums ${r.received_damaged ? "font-semibold text-red-700" : "text-slate-500"}`}>{formatNumber(r.received_damaged)}</td>
                  <td className={`${td} text-right tabular-nums`}>{formatNumber(r.sold)}</td>
                  <td className={`${td} text-right tabular-nums text-slate-500`}>{formatNumber(r.reorder_level)}</td>
                  <td className={td}><StockBadge status={r.stock_status} /></td>
                  <td className={`${td} text-right`}>{can.adjustStock && <button aria-label={`Adjust ${r.name}`} title="Correct stock" onClick={() => setAdjusting(r)} className="grid size-8 place-items-center rounded-lg text-slate-500 hover:bg-slate-50 hover:text-ink"><SlidersHorizontal className="size-4" /></button>}</td>
                </tr>
              ))}
            </tbody>
          </Table>
        )}
      </Card>
      {adjusting && <AdjustModal row={adjusting} onClose={() => setAdjusting(null)} onSaved={() => { setAdjusting(null); reload(); }} />}
    </>
  );
}

function AdjustModal({ row, onClose, onSaved }: { row: StockRow; onClose: () => void; onSaved: () => void }) {
  const [change, setChange] = useState("");
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  async function save(e: React.FormEvent) {
    e.preventDefault();
    const n = Math.trunc(Number(change));
    if (!n) return setErr("Enter a number above or below zero, for example -2 or 5.");
    setBusy(true);
    setErr(null);
    try {
      const { error } = await inv().rpc("inv_adjust_stock", { p_product: row.product_id, p_change: n, p_reason: reason });
      if (error) throw new Error(error.message);
      onSaved();
    } catch (e2) {
      setErr(errorMessage(e2));
      setBusy(false);
    }
  }

  return (
    <Modal open onClose={onClose} title="Correct stock">
      <form onSubmit={save} className="space-y-4">
        <p className="text-sm"><b>{productTitle(row)}</b> currently has <b>{row.on_hand}</b> in stock.</p>
        <Field label="Change (use a minus for loss or breakage)" hint="e.g. -2 removes two units, 5 adds five"><input type="number" step={1} required className={inputCls} value={change} onChange={(e) => setChange(e.target.value)} /></Field>
        <Field label="Reason"><input required className={inputCls} value={reason} onChange={(e) => setReason(e.target.value)} placeholder="e.g. Stock-take count, broken in store" /></Field>
        {err && <Alert tone="bad">{err}</Alert>}
        <div className="flex gap-3">
          <button className={btnPrimary} disabled={busy}>{busy && <Loader2 className="size-4 animate-spin" />} Save correction</button>
          <button type="button" className={btnGhost} onClick={onClose}>Cancel</button>
        </div>
        <p className="text-xs text-slate-500">Every correction is recorded with your name and the time in the audit log.</p>
      </form>
    </Modal>
  );
}
