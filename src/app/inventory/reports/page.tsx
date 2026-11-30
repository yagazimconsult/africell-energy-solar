"use client";

import { useMemo, useState } from "react";
import { ArrowDownRight, ArrowUpRight, BarChart3, Printer, TrendingUp, Wallet } from "lucide-react";
import { Alert, Card, Empty, ErrorBox, Loading, PageHeader, Stat, Table, btnGhost, td, th } from "@/components/inventory/ui";
import { BarChart, DonutChart, HBarChart } from "@/components/inventory/charts";
import { useQuery } from "@/lib/inventory/hooks";
import { fetchMonthlyProductSales, fetchMonthlySales } from "@/lib/inventory/queries";
import { extremes, forecast, lastMonths, trimEmptyStart } from "@/lib/inventory/forecast";
import { formatMonth, formatMonthLong, formatNaira, formatNairaShort, formatNumber } from "@/lib/inventory/format";
import { categoryLabel, type Category } from "@/lib/inventory/types";

const categoryColor: Record<Category, string> = { solar_panel: "#f59e0b", battery: "#3fa34d", inverter: "#1565c0", all_in_one: "#0ea5a4", accessory: "#8b5cf6", other: "#94a3b8" };

export default function ReportsPage() {
  const { data, error, loading, reload } = useQuery(async () => {
    const [monthly, byProduct] = await Promise.all([fetchMonthlySales(), fetchMonthlyProductSales()]);
    return { monthly, byProduct };
  }, "reports");
  const [metric, setMetric] = useState<"revenue" | "units">("revenue");

  const calc = useMemo(() => {
    if (!data) return null;
    const months = trimEmptyStart(lastMonths(data.monthly, 12));
    const { highest, lowest } = extremes(months);
    const proj = forecast(months, 3);
    const window = new Set(months.map((m) => m.month.slice(0, 7)));
    const rows = data.byProduct.filter((r) => window.has(r.month.slice(0, 7)));

    const unitsByMonth = new Map<string, number>();
    const byCat = new Map<Category, number>();
    const byProd = new Map<string, { name: string; units: number; revenue: number }>();
    for (const r of rows) {
      unitsByMonth.set(r.month.slice(0, 7), (unitsByMonth.get(r.month.slice(0, 7)) ?? 0) + Number(r.units));
      byCat.set(r.category, (byCat.get(r.category) ?? 0) + Number(r.revenue));
      const p = byProd.get(r.product_id) ?? { name: r.product_name, units: 0, revenue: 0 };
      p.units += Number(r.units);
      p.revenue += Number(r.revenue);
      byProd.set(r.product_id, p);
    }
    return { months, highest, lowest, proj, unitsByMonth, byCat, byProd };
  }, [data]);

  if (loading && !data) return <Loading />;
  if (error || !data || !calc) return <ErrorBox message={error ?? "No data"} onRetry={reload} />;

  const { months, highest, lowest, proj, unitsByMonth, byCat, byProd } = calc;
  const hasData = months.some((m) => m.revenue > 0);
  const total = months.reduce((a, m) => a + m.revenue, 0);
  const avg = months.length ? total / months.length : 0;
  const next = proj?.[0];
  const top = [...byProd.values()].sort((a, b) => (metric === "revenue" ? b.revenue - a.revenue : b.units - a.units)).slice(0, 8);

  const chartData = [
    ...months.map((m) => ({
      label: formatMonth(m.month).split(" ")[0],
      value: metric === "revenue" ? m.revenue : unitsByMonth.get(m.month.slice(0, 7)) ?? 0,
      tone: m === highest ? ("sun" as const) : m === lowest && months.length > 1 ? ("red" as const) : ("brand" as const),
      note: m === highest ? "best month" : m === lowest ? "weakest month" : undefined,
    })),
  ];

  return (
    <>
      <PageHeader
        title="Sales reports & forecast"
        subtitle="Which months sell best and worst, what sells most, and an estimate of the months ahead. Based on completed sales only."
        actions={<button className={btnGhost} onClick={() => window.print()}><Printer className="size-4" /> Print</button>}
      />

      {!hasData ? (
        <Card><Empty icon={<BarChart3 className="size-5" />} title="Reports will appear after the first sales">Record sales in Aba and this page will show monthly totals, the best and weakest months and a forecast.</Empty></Card>
      ) : (
        <>
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <Stat label="Highest sales month" value={highest ? formatMonthLong(highest.month) : "—"} hint={highest ? formatNaira(highest.revenue) : undefined} icon={<ArrowUpRight className="size-5" />} tone="ok" />
            <Stat label="Lowest sales month" value={lowest ? formatMonthLong(lowest.month) : "—"} hint={lowest ? formatNaira(lowest.revenue) : undefined} icon={<ArrowDownRight className="size-5" />} tone="bad" />
            <Stat label="Average per month" value={formatNaira(avg)} hint={`Over ${months.length} month${months.length === 1 ? "" : "s"}`} icon={<Wallet className="size-5" />} />
            <Stat label="Forecast: next month" value={next ? formatNaira(next.revenue) : "Not enough data"} hint={next ? formatMonthLong(next.month) : "Needs 3 months of sales"} icon={<TrendingUp className="size-5" />} tone="warn" />
          </div>

          <Card
            className="mt-6"
            title={metric === "revenue" ? "Monthly sales (₦)" : "Units sold per month"}
            action={
              <div className="no-print inline-flex rounded-xl bg-slate-50 p-1 text-sm font-semibold">
                {(["revenue", "units"] as const).map((m) => (
                  <button key={m} onClick={() => setMetric(m)} className={`rounded-lg px-3 py-1.5 ${metric === m ? "bg-white text-ink shadow-sm" : "text-slate-500"}`}>{m === "revenue" ? "Revenue" : "Units"}</button>
                ))}
              </div>
            }
          >
            <BarChart
              data={[...chartData, ...(metric === "revenue" && proj ? proj.map((p) => ({ label: formatMonth(p.month).split(" ")[0], value: p.revenue, tone: "ghost" as const, note: "forecast" })) : [])]}
              format={metric === "revenue" ? formatNairaShort : formatNumber}
              height={290}
            />
            <div className="mt-3 flex flex-wrap gap-x-5 gap-y-1 text-xs text-slate-500">
              <span className="inline-flex items-center gap-1.5"><i className="size-2.5 rounded-sm bg-sun" /> Best month</span>
              <span className="inline-flex items-center gap-1.5"><i className="size-2.5 rounded-sm bg-red-600" /> Weakest month</span>
              {metric === "revenue" && proj && <span className="inline-flex items-center gap-1.5"><i className="size-2.5 rounded-sm border border-dashed border-sky bg-brand-50" /> Forecast (estimate)</span>}
            </div>
          </Card>

          <div className="mt-6 grid gap-6 lg:grid-cols-2">
            <Card title="Share of sales by product type">
              <DonutChart
                centerLabel="Total sales"
                format={formatNairaShort}
                data={[...byCat.entries()].sort((a, b) => b[1] - a[1]).map(([c, v]) => ({ label: categoryLabel[c], value: v, color: categoryColor[c] }))}
              />
            </Card>
            <Card title={`Top products by ${metric === "revenue" ? "sales value" : "units sold"}`}>
              <HBarChart data={top.map((t, i) => ({ label: t.name, value: metric === "revenue" ? t.revenue : t.units, tone: i === 0 ? "sun" : "brand" }))} format={metric === "revenue" ? formatNaira : formatNumber} />
            </Card>
          </div>

          <Card className="mt-6" title="Month by month" pad={false}>
            <Table>
              <thead><tr><th className={th}>Month</th><th className={`${th} text-right`}>Sales</th><th className={`${th} text-right`}>Units</th><th className={`${th} text-right`}>Revenue</th></tr></thead>
              <tbody className="divide-y divide-slate-100">
                {[...months].reverse().map((m) => (
                  <tr key={m.month}>
                    <td className={td}>{formatMonthLong(m.month)} {m === highest && <span className="ml-2 rounded-full bg-amber-50 px-2 py-0.5 text-xs font-semibold text-amber-800">Best</span>}{m === lowest && months.length > 1 && <span className="ml-2 rounded-full bg-red-50 px-2 py-0.5 text-xs font-semibold text-red-700">Weakest</span>}</td>
                    <td className={`${td} text-right tabular-nums`}>{m.count}</td>
                    <td className={`${td} text-right tabular-nums`}>{formatNumber(unitsByMonth.get(m.month.slice(0, 7)) ?? 0)}</td>
                    <td className={`${td} text-right font-semibold tabular-nums`}>{formatNaira(m.revenue)}</td>
                  </tr>
                ))}
              </tbody>
            </Table>
          </Card>

          <div className="mt-6">
            <Alert tone="info" title="How the forecast works">
              {proj
                ? "It draws a straight-line trend through your monthly sales and extends it three months ahead. It is an estimate to help planning and ordering from Lagos, not a promise. It becomes more reliable as more months of sales are recorded."
                : "A forecast needs at least three months of recorded sales. Keep recording sales and it will appear automatically."}
            </Alert>
          </div>
        </>
      )}
    </>
  );
}
