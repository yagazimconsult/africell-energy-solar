"use client";

import Link from "next/link";
import { AlertTriangle, ArrowDownRight, ArrowRight, ArrowUpRight, BarChart3, Boxes, PackageCheck, ReceiptText, Truck, Warehouse } from "lucide-react";
import { useInv } from "@/components/inventory/InventoryShell";
import { StockBadge } from "@/components/inventory/badges";
import { Badge, Card, Empty, ErrorBox, Loading, PageHeader, Stat, Table, btnGhost, btnLink, td, th } from "@/components/inventory/ui";
import { BarChart } from "@/components/inventory/charts";
import { useQuery } from "@/lib/inventory/hooks";
import { fetchMonthlySales, fetchSales, fetchShipments, fetchStock } from "@/lib/inventory/queries";
import { extremes, lastMonths } from "@/lib/inventory/forecast";
import { formatDateTime, formatMonth, formatMonthLong, formatNaira, formatNairaShort, formatNumber, productTitle } from "@/lib/inventory/format";
import { categories, categoryLabel } from "@/lib/inventory/types";

const catColor: Record<string, string> = { solar_panel: "bg-sun", battery: "bg-leaf", inverter: "bg-brand", all_in_one: "bg-teal-500", accessory: "bg-violet-500", other: "bg-slate-400" };

export default function DashboardPage() {
  const { profile, role, can } = useInv();
  const { data, error, loading, reload } = useQuery(
    async () => {
      const [stock, shipments, sales, monthly] = await Promise.all([fetchStock(), fetchShipments(), fetchSales(8), fetchMonthlySales()]);
      return { stock, shipments, sales, monthly };
    },
    "dashboard",
  );

  if (loading && !data) return <Loading />;
  if (error || !data) return <ErrorBox message={error ?? "No data"} onRetry={reload} />;

  const { stock, shipments, sales, monthly } = data;
  const active = stock.filter((s) => s.active);
  const alerts = active.filter((s) => s.stock_status !== "ok").sort((a, b) => a.on_hand - b.on_hand);
  const outCount = alerts.filter((s) => s.stock_status === "out").length;
  const unitsOnHand = active.reduce((a, s) => a + Math.max(0, s.on_hand), 0);
  const inTransit = shipments.filter((s) => s.status === "in_transit");
  const arrived = shipments.filter((s) => s.status === "arrived");
  const monthStart = new Date(new Date().getFullYear(), new Date().getMonth(), 1).toISOString();
  const receivedThisMonth = shipments.filter((s) => s.status === "received" && (s.received_at ?? "") >= monthStart);
  const open = [...arrived, ...inTransit];

  const months = lastMonths(monthly, 6);
  const thisMonth = months[months.length - 1];
  const lastMonth = months[months.length - 2];
  const change = lastMonth && lastMonth.revenue > 0 ? ((thisMonth.revenue - lastMonth.revenue) / lastMonth.revenue) * 100 : null;
  const { highest } = extremes(months);

  const byCat = categories
    .map((c) => ({ c, units: active.filter((s) => s.category === c).reduce((a, s) => a + Math.max(0, s.on_hand), 0) }))
    .filter((x) => x.units > 0);
  const maxCat = Math.max(1, ...byCat.map((x) => x.units));

  const hour = Number(new Intl.DateTimeFormat("en-NG", { hour: "numeric", hour12: false, timeZone: "Africa/Lagos" }).format(new Date()));
  const greeting = hour < 12 ? "Good morning" : hour < 17 ? "Good afternoon" : "Good evening";
  const firstName = (profile.full_name ?? "").split(/[\s.]/)[0] || "team";

  return (
    <>
      <PageHeader
        title={`${greeting}, ${firstName}`}
        subtitle={role === "lagos" ? "Live view of Aba: stock, alerts, shipment acknowledgements and sales." : "Live view of stock, shipments from Lagos and sales in Aba. Lagos sees the same figures and alerts."}
        actions={
          <>
            <Link href="/inventory/reports" className={btnGhost}><BarChart3 className="size-4" /> Reports</Link>
            {can.registerShipment && <Link href="/inventory/shipments/new" className={btnGhost}><Truck className="size-4" /> Register shipment</Link>}
          </>
        }
      />

      {alerts.length > 0 && (
        <section className="mb-6 overflow-hidden rounded-xl border border-red-200 bg-white shadow-[0_1px_2px_rgb(15_23_42_/_0.04)]">
          <header className="flex flex-wrap items-center justify-between gap-3 border-b border-red-100 bg-red-50/70 px-5 py-3.5">
            <div className="flex items-center gap-3">
              <span className="grid size-8 place-items-center rounded-lg bg-red-100 text-red-600"><AlertTriangle className="size-4" /></span>
              <div>
                <p className="font-display text-[0.95rem] font-bold text-red-900">
                  {alerts.length} product{alerts.length === 1 ? " needs" : "s need"} restocking
                </p>
                <p className="text-xs text-red-700/80">{outCount > 0 ? `${outCount} out of stock · ` : ""}This alert is visible to Aba and Lagos</p>
              </div>
            </div>
            <Link href="/inventory/stock" className={btnLink}>All stock levels <ArrowRight className="size-4" /></Link>
          </header>
          <div className="grid divide-y divide-slate-100 sm:grid-cols-2 sm:divide-y-0 xl:grid-cols-3">
            {alerts.slice(0, 6).map((s) => (
              <div key={s.product_id} className="flex items-center justify-between gap-3 px-5 py-3.5 sm:border-b sm:border-slate-100">
                <div className="min-w-0">
                  <p className="truncate text-sm font-semibold text-ink">{productTitle(s)}</p>
                  <p className="text-xs text-slate-500">
                    <b className="font-semibold text-ink">{formatNumber(s.on_hand)}</b> left · reorder at {formatNumber(s.reorder_level)}
                    {s.incoming > 0 && <> · <span className="text-brand">{formatNumber(s.incoming)} on the way</span></>}
                  </p>
                </div>
                <StockBadge status={s.stock_status} />
              </div>
            ))}
          </div>
        </section>
      )}

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Stat href="/inventory/stock" label="Units in stock" value={formatNumber(unitsOnHand)} hint={`Across ${active.length} active product${active.length === 1 ? "" : "s"}`} icon={<Boxes className="size-5" />} />
        <Stat
          href="/inventory/stock"
          label="Needs restocking"
          value={alerts.length}
          hint={alerts.length ? `${outCount} out of stock` : "All above reorder level"}
          icon={<AlertTriangle className="size-5" />}
          tone={alerts.length ? "bad" : "ok"}
        />
        <Stat href="/inventory/shipments" label="Shipments on the way" value={open.length} hint={arrived.length ? `${arrived.length} arrived, waiting to offload` : "From Lagos to Aba"} icon={<Truck className="size-5" />} tone="warn" />
        <Stat
          href="/inventory/sales"
          label="Sales this month"
          value={formatNaira(thisMonth?.revenue ?? 0)}
          hint={
            change == null ? (
              `${thisMonth?.count ?? 0} sale${thisMonth?.count === 1 ? "" : "s"} recorded`
            ) : (
              <span className={`inline-flex items-center gap-0.5 font-semibold ${change >= 0 ? "text-emerald-600" : "text-red-600"}`}>
                {change >= 0 ? <ArrowUpRight className="size-3.5" /> : <ArrowDownRight className="size-3.5" />}
                {Math.abs(change).toFixed(0)}% vs last month
              </span>
            )
          }
          icon={<ReceiptText className="size-5" />}
          tone="ok"
        />
      </div>

      <div className="mt-6 grid gap-6 xl:grid-cols-3">
        <Card
          className="xl:col-span-2"
          title="Sales, last 6 months"
          subtitle={highest ? `Best month: ${formatMonthLong(highest.month)}, ${formatNaira(highest.revenue)}` : "Completed sales in naira"}
          action={<Link href="/inventory/reports" className={btnLink}>Full report <ArrowRight className="size-4" /></Link>}
        >
          {months.some((m) => m.revenue > 0) ? (
            <BarChart data={months.map((m) => ({ label: formatMonth(m.month).split(" ")[0], value: m.revenue, tone: m === highest ? "sun" : "brand" }))} format={formatNairaShort} height={250} />
          ) : (
            <Empty icon={<BarChart3 className="size-5" />} title="No sales recorded yet">The chart fills in as soon as the first sale is entered.</Empty>
          )}
        </Card>

        <Card title="Lagos → Aba pipeline" action={<Link href="/inventory/shipments" className={btnLink}>All <ArrowRight className="size-4" /></Link>} pad={false}>
          <div className="grid grid-cols-3 divide-x divide-slate-100 border-b border-slate-100">
            {[
              { label: "In transit", n: inTransit.length, cls: "text-amber-600" },
              { label: "Arrived", n: arrived.length, cls: "text-blue-600" },
              { label: "Received", n: receivedThisMonth.length, cls: "text-emerald-600", hint: "this month" },
            ].map((x) => (
              <div key={x.label} className="px-4 py-4 text-center">
                <p className={`font-display text-2xl font-extrabold tabular-nums ${x.cls}`}>{x.n}</p>
                <p className="mt-0.5 text-xs font-medium text-slate-500">{x.label}{x.hint && <span className="block text-[11px] text-slate-400">{x.hint}</span>}</p>
              </div>
            ))}
          </div>
          {open.length === 0 ? (
            <Empty icon={<Truck className="size-5" />} title="Nothing on the road">Shipments from Lagos appear here until Aba offloads and acknowledges them.</Empty>
          ) : (
            <ul className="divide-y divide-slate-100">
              {open.slice(0, 5).map((s) => (
                <li key={s.id}>
                  <Link href={`/inventory/shipments/${s.id}`} className="flex items-center justify-between gap-3 px-5 py-3.5 transition hover:bg-slate-50">
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-ink">{s.reference}</p>
                      <p className="truncate text-xs text-slate-500">{s.truck_plate ? `${s.truck_plate} · ` : ""}left Lagos {formatDateTime(s.left_lagos_at)}</p>
                    </div>
                    <Badge tone={s.status === "arrived" ? "info" : "warn"}>{s.status === "arrived" ? "Arrived" : "In transit"}</Badge>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>

      <div className="mt-6 grid gap-6 xl:grid-cols-3">
        <Card className="xl:col-span-2" title="Latest sales" action={<Link href="/inventory/sales" className={btnLink}>All sales <ArrowRight className="size-4" /></Link>} pad={false}>
          {sales.length === 0 ? (
            <Empty
              icon={<ReceiptText className="size-5" />}
              title="No sales yet"
              action={can.sell ? <Link href="/inventory/sales/new" className={btnGhost}>Record the first sale</Link> : undefined}
            >
              {role === "lagos" ? "Sales recorded in Aba will show here." : "Every sale creates a numbered receipt that Lagos can open."}
            </Empty>
          ) : (
            <Table>
              <thead>
                <tr><th className={th}>Receipt</th><th className={th}>Customer</th><th className={th}>Date</th><th className={`${th} text-right`}>Amount</th></tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {sales.slice(0, 6).map((s) => (
                  <tr key={s.id}>
                    <td className={td}><Link href={`/inventory/sales/${s.id}`} className="font-semibold text-brand hover:underline">{s.receipt_no}</Link></td>
                    <td className={td}><span className="inline-flex items-center gap-2"><PackageCheck className="size-4 text-emerald-500" />{s.customer_name}</span></td>
                    <td className={`${td} text-slate-500`}>{formatDateTime(s.sold_at)}</td>
                    <td className={`${td} text-right font-semibold tabular-nums`}>{s.status === "void" ? <Badge tone="bad">Cancelled</Badge> : formatNaira(s.total)}</td>
                  </tr>
                ))}
              </tbody>
            </Table>
          )}
        </Card>

        <Card title="Stock by product type" subtitle="Units on hand in Aba">
          {byCat.length === 0 ? (
            <Empty icon={<Warehouse className="size-5" />} title="No stock yet">Stock appears once a shipment from Lagos is acknowledged.</Empty>
          ) : (
            <ul className="space-y-4">
              {byCat.map((x) => (
                <li key={x.c}>
                  <div className="mb-1.5 flex items-baseline justify-between text-sm">
                    <span className="font-medium text-ink">{categoryLabel[x.c]}</span>
                    <span className="font-semibold tabular-nums text-ink">{formatNumber(x.units)}</span>
                  </div>
                  <div className="h-2 overflow-hidden rounded-full bg-slate-100">
                    <div className={`h-full rounded-full ${catColor[x.c]}`} style={{ width: `${(x.units / maxCat) * 100}%` }} />
                  </div>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>
    </>
  );
}
