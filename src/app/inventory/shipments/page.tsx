"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { Plus, Search, Truck } from "lucide-react";
import { useInv } from "@/components/inventory/InventoryShell";
import { Card, Empty, ErrorBox, Loading, PageHeader, Table, btnSun, inputCls, td, th } from "@/components/inventory/ui";
import { ShipmentStatusBadge } from "@/components/inventory/badges";
import { useQuery } from "@/lib/inventory/hooks";
import { fetchShipments } from "@/lib/inventory/queries";
import { formatDateTime, formatNumber } from "@/lib/inventory/format";
import type { ShipmentStatus } from "@/lib/inventory/types";

export default function ShipmentsPage() {
  const { can } = useInv();
  const { data, error, loading, reload } = useQuery(fetchShipments, "shipments");
  const [q, setQ] = useState("");
  const [status, setStatus] = useState<ShipmentStatus | "all">("all");

  const rows = useMemo(() => {
    const needle = q.trim().toLowerCase();
    return (data ?? []).filter((s) => {
      if (status !== "all" && s.status !== status) return false;
      if (!needle) return true;
      return [s.reference, s.waybill_no, s.truck_plate, s.driver_name].some((v) => v?.toLowerCase().includes(needle));
    });
  }, [data, q, status]);

  return (
    <>
      <PageHeader
        title="Shipments from Lagos"
        subtitle="Every container: when it left Lagos, when it reached Aba, when it was offloaded, and what condition it arrived in."
        actions={can.registerShipment && (
          <Link href="/inventory/shipments/new" className={btnSun}>
            <Plus className="size-4" /> Register shipment
          </Link>
        )}
      />
      <Card pad={false}>
        <div className="no-print flex flex-wrap items-center gap-3 border-b border-slate-100 px-4 py-3.5">
          <div className="relative min-w-[220px] flex-1">
            <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-slate-500" />
            <input className={`${inputCls} pl-9`} placeholder="Search reference, waybill, truck or driver" value={q} onChange={(e) => setQ(e.target.value)} />
          </div>
          <select className={`${inputCls} w-auto`} value={status} onChange={(e) => setStatus(e.target.value as ShipmentStatus | "all")}>
            <option value="all">All statuses</option>
            <option value="in_transit">In transit</option>
            <option value="arrived">Arrived, awaiting offload</option>
            <option value="received">Received</option>
          </select>
        </div>
        {loading && !data ? (
          <Loading />
        ) : error ? (
          <div className="p-5"><ErrorBox message={error} onRetry={reload} /></div>
        ) : rows.length === 0 ? (
          <Empty icon={<Truck className="size-5" />} title="No shipments found">{can.registerShipment ? "Register the first shipment when a truck leaves Lagos." : "Shipments registered by Lagos will appear here."}</Empty>
        ) : (
          <Table>
            <thead>
              <tr>
                <th className={th}>Reference</th>
                <th className={th}>Left Lagos</th>
                <th className={th}>Arrived Aba</th>
                <th className={th}>Truck / driver</th>
                <th className={`${th} text-right`}>Items sent</th>
                <th className={th}>Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {rows.map((s) => (
                <tr key={s.id}>
                  <td className={td}>
                    <Link href={`/inventory/shipments/${s.id}`} className="font-semibold text-brand hover:underline">{s.reference}</Link>
                    {s.waybill_no && <p className="text-xs text-slate-500">Waybill {s.waybill_no}</p>}
                  </td>
                  <td className={td}>{formatDateTime(s.left_lagos_at)}</td>
                  <td className={td}>{formatDateTime(s.arrived_at)}</td>
                  <td className={td}>
                    {s.truck_plate ?? "—"}
                    {s.driver_name && <p className="text-xs text-slate-500">{s.driver_name}</p>}
                  </td>
                  <td className={`${td} text-right tabular-nums`}>{formatNumber(s.items.reduce((a, i) => a + i.qty_sent, 0))}</td>
                  <td className={td}><ShipmentStatusBadge s={s} /></td>
                </tr>
              ))}
            </tbody>
          </Table>
        )}
      </Card>
    </>
  );
}
