"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { Download, Footprints, Plus, ReceiptText, Search, Truck } from "lucide-react";
import { useInv } from "@/components/inventory/InventoryShell";
import { Badge, Card, Empty, ErrorBox, Loading, PageHeader, Stat, Table, btnGhost, btnSun, inputCls, td, th } from "@/components/inventory/ui";
import { useQuery } from "@/lib/inventory/hooks";
import { fetchSales } from "@/lib/inventory/queries";
import { downloadCsv, formatDateTime, formatNaira, formatNumber } from "@/lib/inventory/format";
import { paymentLabel } from "@/lib/inventory/types";

export default function SalesPage() {
  const { can } = useInv();
  const { data, error, loading, reload } = useQuery(() => fetchSales(1000), "sales");
  const [q, setQ] = useState("");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");

  // Arriving from the Customers page pre-fills the search with that customer's name.
  useEffect(() => {
    const c = new URLSearchParams(window.location.search).get("customer");
    if (c) setQ(c);
  }, []);

  const rows = useMemo(() => {
    const needle = q.trim().toLowerCase();
    return (data ?? []).filter((s) => {
      const day = s.sold_at.slice(0, 10);
      if (from && day < from) return false;
      if (to && day > to) return false;
      if (!needle) return true;
      return [s.receipt_no, s.customer_name, s.vehicle_plate, s.collector_name, s.customer_phone].some((v) => v?.toLowerCase().includes(needle));
    });
  }, [data, q, from, to]);

  const completed = rows.filter((s) => s.status === "completed");
  const revenue = completed.reduce((a, s) => a + Number(s.total), 0);
  const units = completed.reduce((a, s) => a + s.items.reduce((b, i) => b + i.qty, 0), 0);

  return (
    <>
      <PageHeader
        title="Sales & receipts"
        subtitle="Every sale with the customer, what was sold, who collected it and in what vehicle. Lagos can open any receipt."
        actions={
          <>
            <button className={btnGhost} onClick={() => downloadCsv(`sales-${new Date().toISOString().slice(0, 10)}.csv`, [["Receipt", "Date", "Customer", "Phone", "Items", "Total", "Paid", "Payment", "Vehicle", "On foot", "Collected by", "Good condition", "Status"], ...rows.map((s) => [s.receipt_no, formatDateTime(s.sold_at), s.customer_name, s.customer_phone, s.items.map((i) => `${i.qty} x ${i.product_name}`).join("; "), s.total, s.amount_paid, paymentLabel[s.payment_method], s.vehicle_plate, s.collected_on_foot ? "Yes" : "No", s.collector_name, s.goods_condition_ok ? "Yes" : "No", s.status])])}>
              <Download className="size-4" /> Export CSV
            </button>
            {can.sell && <Link href="/inventory/sales/new" className={btnSun}><Plus className="size-4" /> New sale</Link>}
          </>
        }
      />
      <div className="mb-6 grid gap-4 sm:grid-cols-3">
        <Stat label="Sales shown" value={completed.length} />
        <Stat label="Revenue" value={formatNaira(revenue)} tone="ok" />
        <Stat label="Units sold" value={formatNumber(units)} />
      </div>
      <Card pad={false}>
        <div className="no-print flex flex-wrap items-center gap-3 border-b border-slate-100 px-4 py-3.5">
          <div className="relative min-w-[220px] flex-1">
            <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-slate-500" />
            <input className={`${inputCls} pl-9`} placeholder="Search receipt, customer, vehicle or collector" value={q} onChange={(e) => setQ(e.target.value)} />
          </div>
          <label className="flex items-center gap-2 text-sm text-slate-500">From <input type="date" className={`${inputCls} w-auto`} value={from} onChange={(e) => setFrom(e.target.value)} /></label>
          <label className="flex items-center gap-2 text-sm text-slate-500">To <input type="date" className={`${inputCls} w-auto`} value={to} onChange={(e) => setTo(e.target.value)} /></label>
        </div>
        {loading && !data ? <Loading /> : error ? <div className="p-5"><ErrorBox message={error} onRetry={reload} /></div> : rows.length === 0 ? (
          <Empty icon={<ReceiptText className="size-5" />} title="No sales found">{can.sell ? "Record a sale and its receipt will appear here." : "Sales recorded in Aba will appear here."}</Empty>
        ) : (
          <Table>
            <thead>
              <tr>
                <th className={th}>Receipt</th><th className={th}>Date</th><th className={th}>Customer</th><th className={th}>Goods</th>
                <th className={th}>Collected</th><th className={`${th} text-right`}>Total</th><th className={th}>Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {rows.map((s) => (
                <tr key={s.id} className={`${s.status === "void" ? "opacity-60" : ""}`}>
                  <td className={td}><Link href={`/inventory/sales/${s.id}`} className="font-semibold text-brand hover:underline">{s.receipt_no}</Link></td>
                  <td className={`${td} whitespace-nowrap`}>{formatDateTime(s.sold_at)}</td>
                  <td className={td}>{s.customer_name}{s.customer_phone && <p className="text-xs text-slate-500">{s.customer_phone}</p>}</td>
                  <td className={`${td} max-w-[260px]`}><p className="truncate">{s.items.map((i) => `${i.qty}× ${i.product_name}`).join(", ")}</p></td>
                  <td className={td}>
                    <span className="inline-flex items-center gap-1.5">{s.collected_on_foot ? <><Footprints className="size-3.5 text-slate-500" /> On foot</> : <><Truck className="size-3.5 text-slate-500" /> {s.vehicle_plate}</>}</span>
                    {!s.goods_condition_ok && <p className="text-xs font-semibold text-red-700">Condition issue</p>}
                  </td>
                  <td className={`${td} text-right font-semibold tabular-nums`}>{formatNaira(s.total)}</td>
                  <td className={td}>{s.status === "void" ? <Badge tone="bad">Cancelled</Badge> : Number(s.amount_paid) >= Number(s.total) ? <Badge tone="ok">Paid</Badge> : <Badge tone="warn">Part paid</Badge>}</td>
                </tr>
              ))}
            </tbody>
          </Table>
        )}
      </Card>
    </>
  );
}
