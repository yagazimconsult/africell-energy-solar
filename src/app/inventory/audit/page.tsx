"use client";

import { useState } from "react";
import { History } from "lucide-react";
import { useInv } from "@/components/inventory/InventoryShell";
import { Alert, Badge, Card, Empty, ErrorBox, Loading, PageHeader, Table, inputCls, td, th } from "@/components/inventory/ui";
import { inv, ok } from "@/lib/inventory/client";
import { useQuery } from "@/lib/inventory/hooks";
import { fetchProfiles, nameMap } from "@/lib/inventory/queries";
import { formatDateTime } from "@/lib/inventory/format";
import type { AuditEntry } from "@/lib/inventory/types";

const tableLabel: Record<string, string> = {
  inv_profiles: "Users",
  inv_products: "Products",
  inv_customers: "Customers",
  inv_shipments: "Shipments",
  inv_shipment_items: "Shipment items",
  inv_sales: "Sales",
  inv_sale_items: "Sale items",
  inv_receipt_files: "Receipt files",
  inv_stock_adjustments: "Stock corrections",
};

export default function AuditPage() {
  const { isAdmin } = useInv();
  const { data, error, loading, reload } = useQuery(async () => {
    const [log, profiles] = await Promise.all([
      inv().from("inv_audit_log").select("*").order("changed_at", { ascending: false }).limit(300).then((r) => ok<AuditEntry[]>(r)),
      fetchProfiles(),
    ]);
    return { log, names: nameMap(profiles) };
  }, "audit");
  const [table, setTable] = useState("all");
  const [open, setOpen] = useState<number | null>(null);

  if (!isAdmin) return <Alert tone="warn" title="Administrators only">You do not have access to the audit log.</Alert>;
  if (loading && !data) return <Loading />;
  if (error || !data) return <ErrorBox message={error ?? "No data"} onRetry={reload} />;

  const rows = data.log.filter((r) => table === "all" || r.table_name === table);

  return (
    <>
      <PageHeader title="Audit log" subtitle="A tamper-resistant record of who created, changed or removed information, and when. The latest 300 entries are shown." />
      <Card pad={false}>
        <div className="no-print border-b border-slate-100 px-4 py-3.5">
          <select className={`${inputCls} w-auto`} value={table} onChange={(e) => setTable(e.target.value)}>
            <option value="all">Everything</option>
            {Object.entries(tableLabel).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
          </select>
        </div>
        {rows.length === 0 ? <Empty icon={<History className="size-5" />} title="Nothing recorded yet" /> : (
          <Table>
            <thead><tr><th className={th}>When</th><th className={th}>Who</th><th className={th}>What</th><th className={th}>Action</th><th className={th} /></tr></thead>
            <tbody className="divide-y divide-slate-100">
              {rows.map((r) => (
                <FragmentRow key={r.id} r={r} who={r.actor ? data.names.get(r.actor) ?? "Unknown" : "System"} isOpen={open === r.id} toggle={() => setOpen(open === r.id ? null : r.id)} />
              ))}
            </tbody>
          </Table>
        )}
      </Card>
    </>
  );
}

function FragmentRow({ r, who, isOpen, toggle }: { r: AuditEntry; who: string; isOpen: boolean; toggle: () => void }) {
  const tone = r.action === "INSERT" ? "ok" : r.action === "DELETE" ? "bad" : "info";
  return (
    <>
      <tr>
        <td className={`${td} whitespace-nowrap`}>{formatDateTime(r.changed_at)}</td>
        <td className={td}>{who}</td>
        <td className={td}>{tableLabel[r.table_name] ?? r.table_name}</td>
        <td className={td}><Badge tone={tone}>{r.action === "INSERT" ? "Created" : r.action === "UPDATE" ? "Changed" : "Removed"}</Badge></td>
        <td className={`${td} text-right`}><button onClick={toggle} className="text-sm font-semibold text-brand hover:underline">{isOpen ? "Hide" : "Details"}</button></td>
      </tr>
      {isOpen && (
        <tr>
          <td colSpan={5} className="bg-slate-50 px-4 py-3">
            <div className="grid gap-3 lg:grid-cols-2">
              {r.old_data && <div><p className="mb-1 text-xs font-semibold uppercase text-slate-500">Before</p><pre className="max-h-64 overflow-auto rounded-lg bg-white p-3 text-xs ring-1 ring-slate-200">{JSON.stringify(r.old_data, null, 2)}</pre></div>}
              {r.new_data && <div><p className="mb-1 text-xs font-semibold uppercase text-slate-500">After</p><pre className="max-h-64 overflow-auto rounded-lg bg-white p-3 text-xs ring-1 ring-slate-200">{JSON.stringify(r.new_data, null, 2)}</pre></div>}
            </div>
          </td>
        </tr>
      )}
    </>
  );
}
