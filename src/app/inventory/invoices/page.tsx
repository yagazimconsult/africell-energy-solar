"use client";

import { useState } from "react";
import Link from "next/link";
import { FileText, Plus, Search } from "lucide-react";
import { useInv } from "@/components/inventory/InventoryShell";
import { Alert, Badge, Empty, ErrorBox, Loading, PageHeader, Table, Toolbar, btnSun, inputCls, td, th } from "@/components/inventory/ui";
import { useQuery } from "@/lib/inventory/hooks";
import { fetchInvoices } from "@/lib/inventory/queries";
import { formatDate, formatNaira } from "@/lib/inventory/format";
import { invoiceStatusLabel, type InvoiceStatus } from "@/lib/inventory/types";

const tone: Record<InvoiceStatus, "warn" | "ok" | "muted"> = { open: "warn", paid: "ok", cancelled: "muted" };

export default function InvoicesPage() {
  const { can } = useInv();
  const { data, error, loading, reload } = useQuery(fetchInvoices, "invoices");
  const [q, setQ] = useState("");

  if (loading && data === null && !error) return <Loading />;
  if (error) return <ErrorBox message={error} onRetry={reload} />;

  const newBtn = can.sell && <Link href="/inventory/invoices/new" className={btnSun}><Plus className="size-4" /> New invoice</Link>;
  const header = <PageHeader title="Invoices" subtitle="Proforma invoices: price offers you send a customer before they pay. Making one does not take anything out of stock." actions={newBtn} />;

  if (data === null)
    return (
      <>
        {header}
        <Alert tone="warn" title="Invoices are not switched on yet">An administrator needs to run the invoices SQL in Supabase once.</Alert>
      </>
    );

  const term = q.trim().toLowerCase();
  const rows = data.filter((i) => !term || `${i.invoice_no} ${i.customer_name} ${i.customer_phone ?? ""} ${i.items.map((x) => x.product_name).join(" ")}`.toLowerCase().includes(term));

  return (
    <>
      {header}
      {data.length === 0 ? (
        <Empty title="No invoices yet" icon={<FileText className="size-6" />} action={newBtn}>
          Make an invoice when a customer asks for a price. They pay into the bank accounts printed on it.
        </Empty>
      ) : (
        <>
          <Toolbar>
            <label className="relative w-full max-w-sm">
              <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-slate-400" />
              <input className={`${inputCls} pl-9`} placeholder="Search invoice no., customer or product" value={q} onChange={(e) => setQ(e.target.value)} />
            </label>
          </Toolbar>
          <Table>
            <thead>
              <tr><th className={th}>Invoice</th><th className={th}>Date</th><th className={th}>Customer</th><th className={th}>Items</th><th className={`${th} text-right`}>Total</th><th className={th}>Status</th></tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {rows.map((i) => (
                <tr key={i.id} className="hover:bg-slate-50">
                  <td className={td}><Link href={`/inventory/invoices/${i.id}`} className="font-semibold text-brand hover:underline">{i.invoice_no}</Link></td>
                  <td className={td}>{formatDate(i.issued_on)}</td>
                  <td className={td}>{i.customer_name}</td>
                  <td className={`${td} text-slate-600`}>{i.items.map((x) => `${x.qty} × ${x.product_name.replace("Africell ", "")}`).join(", ")}</td>
                  <td className={`${td} text-right font-semibold tabular-nums`}>{formatNaira(i.total)}</td>
                  <td className={td}><Badge tone={tone[i.status]}>{invoiceStatusLabel[i.status]}</Badge></td>
                </tr>
              ))}
            </tbody>
          </Table>
        </>
      )}
    </>
  );
}
