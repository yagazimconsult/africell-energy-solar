import type { MonthlySales } from "./types";

export interface MonthPoint {
  month: string; // YYYY-MM-01
  revenue: number;
  count: number;
  forecast?: boolean;
}

const key = (d: Date) => `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}-01`;

/** Fills gaps so every month in the window appears (with zero sales), oldest first. */
export function lastMonths(rows: MonthlySales[], months = 12): MonthPoint[] {
  const byMonth = new Map(rows.map((r) => [r.month.slice(0, 7), r]));
  const out: MonthPoint[] = [];
  const now = new Date();
  for (let i = months - 1; i >= 0; i--) {
    const d = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - i, 1));
    const k = key(d);
    const r = byMonth.get(k.slice(0, 7));
    out.push({ month: k, revenue: Number(r?.revenue ?? 0), count: Number(r?.sales_count ?? 0) });
  }
  return out;
}

/** Trims leading months with no activity at all, so a new business does not show a year of empty bars. */
export function trimEmptyStart(points: MonthPoint[]): MonthPoint[] {
  const first = points.findIndex((p) => p.revenue > 0 || p.count > 0);
  return first <= 0 ? points : points.slice(first);
}

export function extremes(points: MonthPoint[]) {
  const active = points.filter((p) => p.count > 0 || p.revenue > 0);
  if (active.length === 0) return { highest: null, lowest: null };
  const highest = active.reduce((a, b) => (b.revenue > a.revenue ? b : a));
  const lowest = active.reduce((a, b) => (b.revenue < a.revenue ? b : a));
  return { highest, lowest };
}

/**
 * A simple, explainable forecast: a straight-line trend (least squares) through the months that have
 * sales, projected forward. It is an estimate, not a promise, and is labelled that way in the app.
 * Needs at least 3 months of sales to say anything useful.
 */
export function forecast(points: MonthPoint[], ahead = 3): MonthPoint[] | null {
  const active = trimEmptyStart(points);
  if (active.length < 3) return null;
  const n = active.length;
  const xs = active.map((_, i) => i);
  const ys = active.map((p) => p.revenue);
  const mx = xs.reduce((a, b) => a + b, 0) / n;
  const my = ys.reduce((a, b) => a + b, 0) / n;
  const denom = xs.reduce((a, x) => a + (x - mx) ** 2, 0) || 1;
  const slope = xs.reduce((a, x, i) => a + (x - mx) * (ys[i] - my), 0) / denom;
  const intercept = my - slope * mx;

  const last = new Date(`${active[n - 1].month.slice(0, 7)}-01T00:00:00Z`);
  const out: MonthPoint[] = [];
  for (let i = 1; i <= ahead; i++) {
    const d = new Date(Date.UTC(last.getUTCFullYear(), last.getUTCMonth() + i, 1));
    out.push({ month: key(d), revenue: Math.max(0, Math.round(intercept + slope * (n - 1 + i))), count: 0, forecast: true });
  }
  return out;
}
