"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { Loader2, Plus, Search, Users } from "lucide-react";
import { useInv } from "@/components/inventory/InventoryShell";
import { Alert, Card, Empty, ErrorBox, Field, Loading, Modal, PageHeader, Table, btnGhost, btnPrimary, btnSun, inputCls, td, th } from "@/components/inventory/ui";
import { inv } from "@/lib/inventory/client";
import { errorMessage, useQuery } from "@/lib/inventory/hooks";
import { fetchCustomers, fetchSales } from "@/lib/inventory/queries";
import { formatDate, formatNaira } from "@/lib/inventory/format";

export default function CustomersPage() {
  const { can } = useInv();
  const { data, error, loading, reload } = useQuery(async () => {
    const [customers, sales] = await Promise.all([fetchCustomers(), fetchSales(2000)]);
    return { customers, sales };
  }, "customers");
  const [q, setQ] = useState("");
  const [adding, setAdding] = useState(false);

  const rows = useMemo(() => {
    const needle = q.trim().toLowerCase();
    const stats = new Map<string, { n: number; total: number; last: string }>();
    for (const s of data?.sales ?? []) {
      if (!s.customer_id || s.status === "void") continue;
      const cur = stats.get(s.customer_id) ?? { n: 0, total: 0, last: s.sold_at };
      cur.n += 1;
      cur.total += Number(s.total);
      if (s.sold_at > cur.last) cur.last = s.sold_at;
      stats.set(s.customer_id, cur);
    }
    return (data?.customers ?? [])
      .filter((c) => !needle || [c.name, c.phone, c.email].some((v) => v?.toLowerCase().includes(needle)))
      .map((c) => ({ c, st: stats.get(c.id) }));
  }, [data, q]);

  return (
    <>
      <PageHeader
        title="Customers"
        subtitle="Everyone who has bought from Aba. Open a sale to see the receipt attached to their name."
        actions={can.manageCustomers && <button className={btnSun} onClick={() => setAdding(true)}><Plus className="size-4" /> Add customer</button>}
      />
      <Card pad={false}>
        <div className="no-print border-b border-slate-100 px-4 py-3.5">
          <div className="relative max-w-md">
            <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-slate-500" />
            <input className={`${inputCls} pl-9`} placeholder="Search name, phone or email" value={q} onChange={(e) => setQ(e.target.value)} />
          </div>
        </div>
        {loading && !data ? <Loading /> : error ? <div className="p-5"><ErrorBox message={error} onRetry={reload} /></div> : rows.length === 0 ? (
          <Empty icon={<Users className="size-5" />} title="No customers yet">Customers are saved when you record a sale and tick “Save this customer”.</Empty>
        ) : (
          <Table>
            <thead><tr><th className={th}>Customer</th><th className={th}>Phone</th><th className={`${th} text-right`}>Purchases</th><th className={`${th} text-right`}>Total spent</th><th className={th}>Last purchase</th></tr></thead>
            <tbody className="divide-y divide-slate-100">
              {rows.map(({ c, st }) => (
                <tr key={c.id}>
                  <td className={td}><Link href={`/inventory/sales?customer=${encodeURIComponent(c.name)}`} className="font-semibold">{c.name}</Link>{c.email && <p className="text-xs text-slate-500">{c.email}</p>}</td>
                  <td className={td}>{c.phone ?? "—"}</td>
                  <td className={`${td} text-right tabular-nums`}>{st?.n ?? 0}</td>
                  <td className={`${td} text-right font-semibold tabular-nums`}>{formatNaira(st?.total ?? 0)}</td>
                  <td className={td}>{st ? formatDate(st.last) : "—"}</td>
                </tr>
              ))}
            </tbody>
          </Table>
        )}
      </Card>
      {adding && <AddModal onClose={() => setAdding(false)} onSaved={() => { setAdding(false); reload(); }} />}
    </>
  );
}

function AddModal({ onClose, onSaved }: { onClose: () => void; onSaved: () => void }) {
  const [f, setF] = useState({ name: "", phone: "", email: "", address: "" });
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  async function save(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setErr(null);
    try {
      const { error } = await inv().from("inv_customers").insert({ name: f.name.trim(), phone: f.phone.trim() || null, email: f.email.trim() || null, address: f.address.trim() || null });
      if (error) throw new Error(error.message);
      onSaved();
    } catch (e2) {
      setErr(errorMessage(e2));
      setBusy(false);
    }
  }

  return (
    <Modal open onClose={onClose} title="Add customer">
      <form onSubmit={save} className="space-y-4">
        <Field label="Name"><input required className={inputCls} value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} /></Field>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Phone"><input type="tel" className={inputCls} value={f.phone} onChange={(e) => setF({ ...f, phone: e.target.value })} /></Field>
          <Field label="Email"><input type="email" className={inputCls} value={f.email} onChange={(e) => setF({ ...f, email: e.target.value })} /></Field>
        </div>
        <Field label="Address"><input className={inputCls} value={f.address} onChange={(e) => setF({ ...f, address: e.target.value })} /></Field>
        {err && <Alert tone="bad">{err}</Alert>}
        <div className="flex gap-3"><button className={btnPrimary} disabled={busy}>{busy && <Loader2 className="size-4 animate-spin" />} Save customer</button><button type="button" className={btnGhost} onClick={onClose}>Cancel</button></div>
      </form>
    </Modal>
  );
}
