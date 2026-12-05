import type { RatingUnit } from "./types";

const naira = new Intl.NumberFormat("en-NG", { style: "currency", currency: "NGN", maximumFractionDigits: 0 });
const compactNaira = new Intl.NumberFormat("en-NG", { style: "currency", currency: "NGN", notation: "compact", maximumFractionDigits: 1 });
const num = new Intl.NumberFormat("en-NG");

export const formatNaira = (n: number | null | undefined) => naira.format(Number(n ?? 0));
export const formatNairaShort = (n: number) => compactNaira.format(n);
export const formatNumber = (n: number | null | undefined) => num.format(Number(n ?? 0));

const dateTime = new Intl.DateTimeFormat("en-NG", { day: "numeric", month: "short", year: "numeric", hour: "numeric", minute: "2-digit", hour12: true, timeZone: "Africa/Lagos" });
const dateOnly = new Intl.DateTimeFormat("en-NG", { day: "numeric", month: "short", year: "numeric", timeZone: "Africa/Lagos" });
const monthYear = new Intl.DateTimeFormat("en-NG", { month: "short", year: "numeric", timeZone: "UTC" });
const monthLong = new Intl.DateTimeFormat("en-NG", { month: "long", year: "numeric", timeZone: "UTC" });

export const formatDateTime = (iso: string | null | undefined) => (iso ? dateTime.format(new Date(iso)) : "—");
export const formatDate = (iso: string | null | undefined) => (iso ? dateOnly.format(new Date(iso)) : "—");
/** month is a "YYYY-MM-DD" string for the first day of a month. */
export const formatMonth = (month: string) => monthYear.format(new Date(`${month.slice(0, 7)}-01T00:00:00Z`));
export const formatMonthLong = (month: string) => monthLong.format(new Date(`${month.slice(0, 7)}-01T00:00:00Z`));

/** Value for an <input type="datetime-local"> in the user's local time. */
export function nowLocal(): string {
  const d = new Date();
  d.setMinutes(d.getMinutes() - d.getTimezoneOffset());
  return d.toISOString().slice(0, 16);
}

/** Converts a datetime-local value to an ISO timestamp for Supabase. Empty stays empty. */
export function localToIso(v: string): string {
  return v ? new Date(v).toISOString() : "";
}

export function ratingLabel(value: number | null, unit: RatingUnit | null) {
  if (value == null || !unit) return "";
  return `${Number(value)}${unit === "W" || unit === "V" ? "" : " "}${unit}`;
}

export function productTitle(p: { name: string; rating_value: number | null; rating_unit: RatingUnit | null }) {
  const r = ratingLabel(p.rating_value, p.rating_unit);
  return r && !p.name.toLowerCase().includes(r.toLowerCase().replace(" ", "")) ? `${p.name} (${r})` : p.name;
}

export function toCsv(rows: (string | number | null | undefined)[][]): string {
  return rows
    .map((r) =>
      r
        .map((c) => {
          const s = c == null ? "" : String(c);
          return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
        })
        .join(","),
    )
    .join("\n");
}

export function downloadCsv(filename: string, rows: (string | number | null | undefined)[][]) {
  const blob = new Blob(["﻿" + toCsv(rows)], { type: "text/csv;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

const ONES = ["", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten", "eleven", "twelve", "thirteen", "fourteen", "fifteen", "sixteen", "seventeen", "eighteen", "nineteen"];
const TENS = ["", "", "twenty", "thirty", "forty", "fifty", "sixty", "seventy", "eighty", "ninety"];

function underThousand(n: number): string {
  const h = Math.floor(n / 100);
  const r = n % 100;
  const rest = r < 20 ? ONES[r] : `${TENS[Math.floor(r / 10)]}${r % 10 ? "-" + ONES[r % 10] : ""}`;
  return [h ? `${ONES[h]} hundred` : "", rest].filter(Boolean).join(" and ");
}

/** 912000 → "Nine hundred and twelve thousand naira only" (British style, as used on Nigerian invoices). */
export function nairaInWords(amount: number): string {
  let n = Math.floor(Math.abs(Number(amount) || 0));
  const kobo = Math.round((Math.abs(Number(amount) || 0) - n) * 100);
  if (n === 0 && kobo === 0) return "Zero naira only";
  const parts: string[] = [];
  const scales: [number, string][] = [[1e12, "trillion"], [1e9, "billion"], [1e6, "million"], [1e3, "thousand"]];
  for (const [v, w] of scales) {
    if (n >= v) {
      parts.push(`${underThousand(Math.floor(n / v))} ${w}`);
      n %= v;
    }
  }
  if (n) parts.push(n < 100 && parts.length ? `and ${underThousand(n)}` : underThousand(n));
  let words = `${parts.join(" ")} naira`;
  if (kobo) words += `, ${underThousand(kobo)} kobo`;
  words += " only";
  return words.charAt(0).toUpperCase() + words.slice(1);
}
