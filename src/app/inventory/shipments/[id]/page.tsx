"use client";

import { useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { CheckCircle2, Circle, Loader2, Printer, ShieldCheck } from "lucide-react";
import { useInv } from "@/components/inventory/InventoryShell";
import { ShipmentStatusBadge } from "@/components/inventory/badges";
import { WaybillFiles } from "@/components/inventory/WaybillFiles";
import { Alert, Badge, CheckCard, Card, DetailList, ErrorBox, Field, Loading, Modal, PageHeader, Table, btnGhost, btnPrimary, btnSun, inputCls, td, th } from "@/components/inventory/ui";
import { inv } from "@/lib/inventory/client";
import { errorMessage, useQuery } from "@/lib/inventory/hooks";
import { fetchProfiles, fetchShipment, nameMap } from "@/lib/inventory/queries";
import { formatDateTime, localToIso, nowLocal, productTitle } from "@/lib/inventory/format";
import type { Shipment } from "@/lib/inventory/types";

export default function ShipmentDetailPage() {
  const { id } = useParams<{ id: string }>();
  const { can } = useInv();
  const { data, error, loading, reload } = useQuery(async () => {
    const [shipment, profiles] = await Promise.all([fetchShipment(id), fetchProfiles()]);
    return { shipment, names: nameMap(profiles) };
  }, `shipment-${id}`);
  const [arriveOpen, setArriveOpen] = useState(false);
  const [receiveOpen, setReceiveOpen] = useState(false);

  if (loading && !data) return <Loading />;
  if (error || !data) return <ErrorBox message={error ?? "No data"} onRetry={reload} />;
  const { shipment: s, names } = data;
  if (!s) return <Alert tone="warn" title="Shipment not found">It may have been removed. <Link className="font-semibold underline" href="/inventory/shipments">Back to shipments</Link></Alert>;

  const totalSent = s.items.reduce((a, i) => a + i.qty_sent, 0);
  const totalGood = s.items.reduce((a, i) => a + (i.qty_good ?? 0), 0);
  const totalDamaged = s.items.reduce((a, i) => a + i.qty_damaged, 0);
  const totalMissing = s.status === "received" ? totalSent - totalGood - totalDamaged : 0;

  const steps = [
    { label: "Left Lagos", at: s.left_lagos_at, by: s.created_by ? `Registered by ${names.get(s.created_by) ?? "Lagos"}` : undefined },
    { label: "Arrived in Aba", at: s.arrived_at },
    { label: "Offloading started", at: s.offload_started_at },
    { label: "Offloading finished", at: s.offload_completed_at },
    { label: "Acknowledged by Aba", at: s.received_at, by: s.received_by ? `Checked by ${names.get(s.received_by) ?? "Aba staff"}` : undefined },
  ];

  return (
    <>
      <PageHeader
        back={{ href: "/inventory/shipments", label: "All shipments" }}
        eyebrow="Shipment"
        title={s.reference}
        subtitle={`From ${s.origin}${s.waybill_no ? ` · Waybill ${s.waybill_no}` : ""}`}
        actions={
          <>
            <ShipmentStatusBadge s={s} />
            <button className={btnGhost} onClick={() => window.print()}><Printer className="size-4" /> Print</button>
            {can.receiveShipment && s.status === "in_transit" && <button className={btnGhost} onClick={() => setArriveOpen(true)}>Mark as arrived</button>}
            {can.receiveShipment && s.status !== "received" && <button className={btnSun} onClick={() => setReceiveOpen(true)}>Record offload &amp; condition</button>}
          </>
        }
      />

      {s.status === "received" && (
        <div className="mb-6">
          {s.all_good ? (
            <Alert tone="ok" title="Acknowledged: everything arrived in good condition">
              Aba confirmed all {totalSent} item{totalSent === 1 ? "" : "s"} arrived complete and undamaged. Lagos can see this confirmation.
            </Alert>
          ) : (
            <Alert tone="warn" title="Acknowledged with problems">
              {totalGood} good, {totalDamaged} damaged{totalMissing > 0 ? `, ${totalMissing} missing` : ""} out of {totalSent} sent. Damaged items are not added to sellable stock.
            </Alert>
          )}
        </div>
      )}

      <div className="grid gap-6 lg:grid-cols-3">
        <Card title="Journey" className="lg:col-span-1">
          <ol className="relative space-y-5">
            {steps.map((st, i) => {
              const done = Boolean(st.at);
              return (
                <li key={st.label} className="flex gap-3">
                  <div className="flex flex-col items-center">
                    {done ? <CheckCircle2 className="size-5 text-emerald-600" /> : <Circle className="size-5 text-slate-300" />}
                    {i < steps.length - 1 && <span className={`mt-1 w-px flex-1 ${done ? "bg-emerald-200" : "bg-slate-200"}`} />}
                  </div>
                  <div className="pb-1">
                    <p className={`text-sm font-semibold ${done ? "text-ink" : "text-slate-500"}`}>{st.label}</p>
                    <p className="text-sm text-slate-500">{done ? formatDateTime(st.at) : "Not yet"}</p>
                    {done && st.by && <p className="text-xs text-slate-500">{st.by}</p>}
                  </div>
                </li>
              );
            })}
          </ol>
          {(s.arrived_at || s.offload_completed_at) && (
            <dl className="mt-6 grid grid-cols-2 gap-3 border-t border-slate-100 pt-5">
              <div className="rounded-lg bg-slate-50 px-3 py-2.5">
                <dt className="text-xs text-slate-500">Time on the road</dt>
                <dd className="mt-0.5 text-sm font-semibold text-ink">{duration(s.left_lagos_at, s.arrived_at)}</dd>
              </div>
              <div className="rounded-lg bg-slate-50 px-3 py-2.5">
                <dt className="text-xs text-slate-500">Offloading took</dt>
                <dd className="mt-0.5 text-sm font-semibold text-ink">{duration(s.offload_started_at, s.offload_completed_at)}</dd>
              </div>
            </dl>
          )}
        </Card>

        <div className="space-y-6 lg:col-span-2">
          <Card title="Truck">
            <DetailList
              items={[
                { label: "Plate number", value: s.truck_plate },
                { label: "Driver", value: s.driver_name },
                { label: "Driver phone", value: s.driver_phone },
                { label: "Waybill / container", value: s.waybill_no },
                { label: "Registered by", value: s.created_by ? names.get(s.created_by) : null },
                { label: "Items on board", value: `${totalSent} units` },
              ]}
            />
            {s.lagos_notes && <p className="mt-5 rounded-lg border-l-[3px] border-brand bg-slate-50 px-4 py-3 text-sm"><b>Note from Lagos:</b> {s.lagos_notes}</p>}
            {s.aba_notes && <p className="mt-3 rounded-lg border-l-[3px] border-sun-2 bg-slate-50 px-4 py-3 text-sm"><b>Note from Aba:</b> {s.aba_notes}</p>}
          </Card>

          <WaybillFiles shipmentId={s.id} names={names} />

          <Card title="Items" pad={false}>
            <Table>
              <thead>
                <tr>
                  <th className={th}>Product</th>
                  <th className={`${th} text-right`}>Sent</th>
                  <th className={`${th} text-right`}>Good</th>
                  <th className={`${th} text-right`}>Damaged</th>
                  <th className={`${th} text-right`}>Missing</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {s.items.map((i) => {
                  const counted = i.qty_good != null;
                  const missing = counted ? i.qty_sent - (i.qty_good ?? 0) - i.qty_damaged : 0;
                  return (
                    <tr key={i.id}>
                      <td className={td}>
                        <p className="font-semibold">{i.product ? productTitle(i.product) : "Unknown product"}</p>
                        {i.product && <p className="text-xs text-slate-500">{i.product.sku}</p>}
                        {i.damage_notes && <p className="mt-1 text-xs text-red-700">{i.damage_notes}</p>}
                      </td>
                      <td className={`${td} text-right tabular-nums`}>{i.qty_sent}</td>
                      <td className={`${td} text-right tabular-nums`}>{counted ? i.qty_good : "—"}</td>
                      <td className={`${td} text-right tabular-nums ${i.qty_damaged ? "font-semibold text-red-700" : ""}`}>{counted ? i.qty_damaged : "—"}</td>
                      <td className={`${td} text-right tabular-nums ${missing ? "font-semibold text-amber-700" : ""}`}>{counted ? missing : "—"}</td>
                    </tr>
                  );
                })}
              </tbody>
              <tfoot className="border-t border-slate-200 bg-slate-50 font-semibold">
                <tr>
                  <td className={td}>Total</td>
                  <td className={`${td} text-right tabular-nums`}>{totalSent}</td>
                  <td className={`${td} text-right tabular-nums`}>{s.status === "received" ? totalGood : "—"}</td>
                  <td className={`${td} text-right tabular-nums`}>{s.status === "received" ? totalDamaged : "—"}</td>
                  <td className={`${td} text-right tabular-nums`}>{s.status === "received" ? totalMissing : "—"}</td>
                </tr>
              </tfoot>
            </Table>
          </Card>

          {s.status === "received" && (
            <Card>
              <div className="flex items-start gap-3">
                <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-emerald-50 text-emerald-600"><ShieldCheck className="size-5" /></span>
                <div className="text-sm">
                  <p className="font-display font-bold">Acknowledgement of receipt</p>
                  <p className="mt-1 text-slate-500">
                    Received by <b className="text-ink">{s.received_by ? names.get(s.received_by) ?? "Aba staff" : "Aba staff"}</b> on {formatDateTime(s.received_at)}.
                    Offloading took place {formatDateTime(s.offload_started_at)} to {formatDateTime(s.offload_completed_at)}.
                  </p>
                  <div className="mt-2"><Badge tone={s.all_good ? "ok" : "warn"}>{s.all_good ? "All in good condition" : "Damage or shortage recorded"}</Badge></div>
                </div>
              </div>
            </Card>
          )}
        </div>
      </div>

      {arriveOpen && <ArriveModal open onClose={() => setArriveOpen(false)} shipment={s} onDone={() => { setArriveOpen(false); reload(); }} />}
      {receiveOpen && <ReceiveModal open onClose={() => setReceiveOpen(false)} shipment={s} onDone={() => { setReceiveOpen(false); reload(); }} />}
    </>
  );
}

function ArriveModal({ open, onClose, shipment, onDone }: { open: boolean; onClose: () => void; shipment: Shipment; onDone: () => void }) {
  const [at, setAt] = useState(nowLocal());
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  async function save() {
    setBusy(true);
    setErr(null);
    try {
      const { error } = await inv().rpc("inv_mark_arrived", { p_id: shipment.id, p_arrived_at: localToIso(at) });
      if (error) throw new Error(error.message);
      onDone();
    } catch (e) {
      setErr(errorMessage(e));
    }
    setBusy(false);
  }

  return (
    <Modal open={open} onClose={onClose} title="Truck has arrived in Aba">
      <div className="space-y-4">
        <Field label="Date and time the truck arrived"><input type="datetime-local" className={inputCls} value={at} onChange={(e) => setAt(e.target.value)} /></Field>
        {err && <Alert tone="bad">{err}</Alert>}
        <div className="flex gap-3">
          <button className={btnPrimary} onClick={save} disabled={busy}>{busy && <Loader2 className="size-4 animate-spin" />} Save arrival</button>
          <button className={btnGhost} onClick={onClose}>Cancel</button>
        </div>
      </div>
    </Modal>
  );
}

interface Count { good: string; damaged: string; notes: string }

function ReceiveModal({ open, onClose, shipment, onDone }: { open: boolean; onClose: () => void; shipment: Shipment; onDone: () => void }) {
  const [arrivedAt, setArrivedAt] = useState(shipment.arrived_at ? toLocal(shipment.arrived_at) : nowLocal());
  const [startAt, setStartAt] = useState(nowLocal());
  const [endAt, setEndAt] = useState(nowLocal());
  const [allGood, setAllGood] = useState(true);
  const [notes, setNotes] = useState("");
  const [counts, setCounts] = useState<Record<string, Count>>(() =>
    Object.fromEntries(shipment.items.map((i) => [i.id, { good: String(i.qty_sent), damaged: "0", notes: "" }])),
  );
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  const setCount = (id: string, patch: Partial<Count>) => setCounts((c) => ({ ...c, [id]: { ...c[id], ...patch } }));

  async function save() {
    setErr(null);
    if (!allGood) {
      for (const i of shipment.items) {
        const c = counts[i.id];
        const good = Number(c.good);
        const damaged = Number(c.damaged);
        if (!Number.isInteger(good) || !Number.isInteger(damaged) || good < 0 || damaged < 0) return setErr("Counts must be whole numbers, zero or more.");
        if (good + damaged > i.qty_sent) return setErr(`Good plus damaged is more than the ${i.qty_sent} sent for ${i.product?.name ?? "an item"}.`);
      }
    }
    setBusy(true);
    try {
      const { error } = await inv().rpc("inv_receive_shipment", {
        p_id: shipment.id,
        p: {
          arrived_at: localToIso(arrivedAt),
          offload_started_at: localToIso(startAt),
          offload_completed_at: localToIso(endAt),
          all_good: allGood,
          notes,
          items: shipment.items.map((i) => ({ item_id: i.id, qty_good: Number(counts[i.id].good), qty_damaged: Number(counts[i.id].damaged), damage_notes: counts[i.id].notes })),
        },
      });
      if (error) throw new Error(error.message);
      onDone();
    } catch (e) {
      setErr(errorMessage(e));
    }
    setBusy(false);
  }

  return (
    <Modal open={open} onClose={onClose} title="Offload and condition check" wide>
      <div className="space-y-5">
        <div className="grid gap-4 sm:grid-cols-3">
          <Field label="Truck arrived"><input type="datetime-local" className={inputCls} value={arrivedAt} onChange={(e) => setArrivedAt(e.target.value)} /></Field>
          <Field label="Offloading started"><input type="datetime-local" className={inputCls} value={startAt} onChange={(e) => setStartAt(e.target.value)} /></Field>
          <Field label="Offloading finished"><input type="datetime-local" className={inputCls} value={endAt} onChange={(e) => setEndAt(e.target.value)} /></Field>
        </div>

        <CheckCard
          checked={allGood}
          onChange={setAllGood}
          title="Everything arrived in good condition"
          description="Tick this if every item arrived complete and undamaged. Untick to count good and damaged items one by one."
        />

        {!allGood && (
          <div className="space-y-3">
            {shipment.items.map((i) => {
              const c = counts[i.id];
              return (
                <div key={i.id} className="rounded-xl border border-slate-200 p-3.5">
                  <p className="text-sm font-semibold">{i.product ? productTitle(i.product) : "Product"} <span className="font-normal text-slate-500">· {i.qty_sent} sent</span></p>
                  <div className="mt-2.5 grid gap-3 sm:grid-cols-[110px_110px_1fr]">
                    <Field label="Good"><input type="number" min={0} className={inputCls} value={c.good} onChange={(e) => setCount(i.id, { good: e.target.value })} /></Field>
                    <Field label="Damaged"><input type="number" min={0} className={inputCls} value={c.damaged} onChange={(e) => setCount(i.id, { damaged: e.target.value })} /></Field>
                    <Field label="What is wrong (optional)"><input className={inputCls} value={c.notes} onChange={(e) => setCount(i.id, { notes: e.target.value })} placeholder="e.g. cracked glass, dented casing" /></Field>
                  </div>
                </div>
              );
            })}
          </div>
        )}

        <Field label="Notes for Lagos (optional)"><textarea rows={2} className={inputCls} value={notes} onChange={(e) => setNotes(e.target.value)} /></Field>
        {err && <Alert tone="bad">{err}</Alert>}
        <div className="flex flex-wrap gap-3">
          <button className={btnSun} onClick={save} disabled={busy}>{busy && <Loader2 className="size-4 animate-spin" />} Save &amp; acknowledge</button>
          <button className={btnGhost} onClick={onClose}>Cancel</button>
        </div>
        <p className="text-xs text-slate-500">Good items are added to stock. Damaged items are recorded but never added to sellable stock. Lagos will see this acknowledgement.</p>
      </div>
    </Modal>
  );
}

function toLocal(iso: string) {
  const d = new Date(iso);
  d.setMinutes(d.getMinutes() - d.getTimezoneOffset());
  return d.toISOString().slice(0, 16);
}

/** "1 day 4 h" style duration between two timestamps, or a dash if either is missing. */
function duration(from: string | null, to: string | null) {
  if (!from || !to) return "—";
  const mins = Math.max(0, Math.round((new Date(to).getTime() - new Date(from).getTime()) / 60000));
  const d = Math.floor(mins / 1440);
  const h = Math.floor((mins % 1440) / 60);
  const m = mins % 60;
  if (d) return `${d} day${d === 1 ? "" : "s"}${h ? ` ${h} h` : ""}`;
  if (h) return `${h} h${m ? ` ${m} min` : ""}`;
  return `${m} min`;
}
