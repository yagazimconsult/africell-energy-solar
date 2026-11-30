"use client";

import { useEffect } from "react";
import Link from "next/link";
import { AlertTriangle, ArrowLeft, CheckCircle2, Info, Loader2, X } from "lucide-react";

/* ------------------------------------------------------------------------------------------
   Design tokens for the inventory app. One place for every control style, so all screens match.
   ------------------------------------------------------------------------------------------ */

export const inputCls =
  "h-11 w-full rounded-lg border border-slate-200 bg-white px-3.5 text-sm text-ink shadow-[0_1px_0_rgb(15_23_42_/_0.02)] outline-none transition placeholder:text-slate-400 hover:border-slate-300 focus:border-brand focus:ring-4 focus:ring-brand/10 disabled:cursor-not-allowed disabled:bg-slate-50 disabled:text-slate-400 [&:is(textarea)]:h-auto [&:is(textarea)]:py-2.5";

const btnBase =
  "inline-flex h-10 items-center justify-center gap-2 whitespace-nowrap rounded-lg px-4 text-sm font-semibold transition focus-visible:outline-none focus-visible:ring-4 disabled:cursor-not-allowed disabled:opacity-55";
export const btnPrimary = `${btnBase} bg-brand text-white shadow-sm hover:bg-brand-600 focus-visible:ring-brand/20`;
export const btnSun = `${btnBase} bg-sun-2 text-white shadow-[0_6px_16px_-8px_rgb(249_115_22_/_0.8)] hover:bg-[#ea6a0c] focus-visible:ring-sun/25`;
export const btnGhost = `${btnBase} border border-slate-200 bg-white text-ink hover:border-slate-300 hover:bg-slate-50 focus-visible:ring-slate-200`;
export const btnDanger = `${btnBase} bg-red-600 text-white hover:bg-red-700 focus-visible:ring-red-200`;
export const btnLink = "inline-flex items-center gap-1.5 text-sm font-semibold text-brand hover:text-brand-600 hover:underline underline-offset-4";

export const th = "px-4 py-3 text-left text-[11px] font-semibold uppercase tracking-[0.08em] text-slate-500 whitespace-nowrap";
export const td = "px-4 py-3.5 text-sm text-ink align-middle";

/* ---------------------------------- Page structure ---------------------------------- */

export function PageHeader({
  title,
  subtitle,
  actions,
  eyebrow,
  back,
}: {
  title: string;
  subtitle?: string;
  actions?: React.ReactNode;
  eyebrow?: string;
  back?: { href: string; label: string };
}) {
  return (
    <div className="mb-7">
      {back && (
        <Link href={back.href} className="no-print mb-3 inline-flex items-center gap-1.5 text-sm font-medium text-slate-500 hover:text-ink">
          <ArrowLeft className="size-4" /> {back.label}
        </Link>
      )}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="min-w-0">
          {eyebrow && <p className="mb-1.5 text-xs font-semibold uppercase tracking-[0.12em] text-brand">{eyebrow}</p>}
          <h1 className="font-display text-[1.65rem] font-extrabold leading-tight tracking-tight text-ink">{title}</h1>
          {subtitle && <p className="mt-1.5 max-w-3xl text-[0.94rem] leading-relaxed text-slate-500">{subtitle}</p>}
        </div>
        {actions && <div className="no-print flex flex-wrap items-center gap-2">{actions}</div>}
      </div>
    </div>
  );
}

export function Card({
  title,
  subtitle,
  action,
  children,
  className = "",
  pad = true,
}: {
  title?: string;
  subtitle?: string;
  action?: React.ReactNode;
  children: React.ReactNode;
  className?: string;
  pad?: boolean;
}) {
  return (
    <section className={`overflow-hidden rounded-xl border border-slate-200/80 bg-white shadow-[0_1px_2px_rgb(15_23_42_/_0.04)] ${className}`}>
      {(title || action) && (
        <header className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 px-5 py-4">
          <div className="min-w-0">
            {title && <h2 className="font-display text-[0.98rem] font-bold text-ink">{title}</h2>}
            {subtitle && <p className="mt-0.5 text-xs text-slate-500">{subtitle}</p>}
          </div>
          {action}
        </header>
      )}
      <div className={pad ? "p-5" : ""}>{children}</div>
    </section>
  );
}

/** A labelled block inside a form card, e.g. "Customer" or "Payment". */
export function FormSection({ title, description, children }: { title: string; description?: string; children: React.ReactNode }) {
  return (
    <div className="grid gap-x-8 gap-y-4 border-b border-slate-100 py-6 first:pt-0 last:border-0 last:pb-0 lg:grid-cols-[220px_1fr]">
      <div>
        <h3 className="font-display text-sm font-bold text-ink">{title}</h3>
        {description && <p className="mt-1 text-xs leading-relaxed text-slate-500">{description}</p>}
      </div>
      <div className="min-w-0">{children}</div>
    </div>
  );
}

/* ---------------------------------- Status and figures ---------------------------------- */

type Tone = "ok" | "warn" | "bad" | "info" | "muted";
const toneCls: Record<Tone, string> = {
  ok: "bg-emerald-50 text-emerald-700 ring-emerald-600/15",
  warn: "bg-amber-50 text-amber-800 ring-amber-600/20",
  bad: "bg-red-50 text-red-700 ring-red-600/15",
  info: "bg-blue-50 text-blue-700 ring-blue-600/15",
  muted: "bg-slate-100 text-slate-600 ring-slate-500/15",
};
const dotCls: Record<Tone, string> = { ok: "bg-emerald-500", warn: "bg-amber-500", bad: "bg-red-500", info: "bg-blue-500", muted: "bg-slate-400" };

export function Badge({ tone = "muted", children }: { tone?: Tone; children: React.ReactNode }) {
  return (
    <span className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-md px-2 py-0.5 text-xs font-semibold ring-1 ring-inset ${toneCls[tone]}`}>
      <span className={`size-1.5 rounded-full ${dotCls[tone]}`} />
      {children}
    </span>
  );
}

export function Stat({
  label,
  value,
  hint,
  icon,
  tone = "info",
  href,
}: {
  label: string;
  value: React.ReactNode;
  hint?: React.ReactNode;
  icon?: React.ReactNode;
  tone?: Tone;
  href?: string;
}) {
  const iconTone: Record<Tone, string> = {
    ok: "bg-emerald-50 text-emerald-600",
    warn: "bg-amber-50 text-amber-600",
    bad: "bg-red-50 text-red-600",
    info: "bg-blue-50 text-brand",
    muted: "bg-slate-100 text-slate-500",
  };
  const body = (
    <div className="flex h-full items-start gap-4 rounded-xl border border-slate-200/80 bg-white p-5 shadow-[0_1px_2px_rgb(15_23_42_/_0.04)] transition group-hover:border-slate-300 group-hover:shadow-md">
      {icon && <span className={`grid size-11 shrink-0 place-items-center rounded-lg ${iconTone[tone]}`}>{icon}</span>}
      <div className="min-w-0">
        <p className="text-[13px] font-medium text-slate-500">{label}</p>
        <p className="mt-1 truncate font-display text-[1.6rem] font-extrabold leading-tight tracking-tight text-ink tabular-nums">{value}</p>
        {hint && <p className="mt-1 text-xs text-slate-500">{hint}</p>}
      </div>
    </div>
  );
  return href ? (
    <Link href={href} className="group block focus-visible:outline-none">
      {body}
    </Link>
  ) : (
    <div className="group">{body}</div>
  );
}

export function Alert({ tone = "info", title, children }: { tone?: "info" | "ok" | "warn" | "bad"; title?: string; children?: React.ReactNode }) {
  const styles = {
    info: "border-blue-200 bg-blue-50/70 text-blue-900",
    ok: "border-emerald-200 bg-emerald-50/70 text-emerald-900",
    warn: "border-amber-200 bg-amber-50/80 text-amber-900",
    bad: "border-red-200 bg-red-50/80 text-red-900",
  }[tone];
  const iconColor = { info: "text-blue-600", ok: "text-emerald-600", warn: "text-amber-600", bad: "text-red-600" }[tone];
  const Icon = tone === "ok" ? CheckCircle2 : tone === "info" ? Info : AlertTriangle;
  return (
    <div className={`flex gap-3 rounded-lg border px-4 py-3.5 text-sm ${styles}`} role={tone === "bad" ? "alert" : "status"}>
      <Icon className={`mt-0.5 size-[18px] shrink-0 ${iconColor}`} />
      <div className="min-w-0 leading-relaxed">
        {title && <p className="font-semibold">{title}</p>}
        {children && <div className={title ? "mt-0.5 opacity-90" : ""}>{children}</div>}
      </div>
    </div>
  );
}

/* ---------------------------------- Forms ---------------------------------- */

export function Field({ label, hint, children, className = "", optional = false }: { label: string; hint?: string; children: React.ReactNode; className?: string; optional?: boolean }) {
  return (
    <label className={`block ${className}`}>
      <span className="mb-1.5 flex items-baseline gap-1.5 text-[13px] font-semibold text-slate-700">
        {label}
        {optional && <span className="text-xs font-normal text-slate-400">Optional</span>}
      </span>
      {children}
      {hint && <span className="mt-1.5 block text-xs text-slate-500">{hint}</span>}
    </label>
  );
}

/** A large tick box with a title and explanation, used for "All in good condition" style confirmations. */
export function CheckCard({ checked, onChange, title, description }: { checked: boolean; onChange: (v: boolean) => void; title: string; description: string }) {
  return (
    <label className={`flex cursor-pointer items-start gap-3.5 rounded-lg border p-4 transition ${checked ? "border-emerald-300 bg-emerald-50/70" : "border-slate-200 bg-white hover:bg-slate-50"}`}>
      <input type="checkbox" className="mt-0.5 size-[18px] shrink-0 accent-emerald-600" checked={checked} onChange={(e) => onChange(e.target.checked)} />
      <span>
        <span className="block text-sm font-semibold text-ink">{title}</span>
        <span className="mt-0.5 block text-xs leading-relaxed text-slate-500">{description}</span>
      </span>
    </label>
  );
}

/* ---------------------------------- Loading, errors, empty ---------------------------------- */

export function Loading({ label = "Loading…" }: { label?: string }) {
  return (
    <div className="space-y-4" aria-busy="true" aria-label={label}>
      <div className="h-8 w-64 animate-pulse rounded-lg bg-slate-200/70" />
      <div className="h-4 w-96 max-w-full animate-pulse rounded bg-slate-200/60" />
      <div className="grid gap-4 pt-3 sm:grid-cols-2 xl:grid-cols-4">
        {[0, 1, 2, 3].map((i) => <div key={i} className="h-[104px] animate-pulse rounded-xl bg-white ring-1 ring-slate-200/80" />)}
      </div>
      <div className="h-72 animate-pulse rounded-xl bg-white ring-1 ring-slate-200/80" />
    </div>
  );
}

export function Spinner({ className = "size-4" }: { className?: string }) {
  return <Loader2 className={`${className} animate-spin`} />;
}

export function ErrorBox({ message, onRetry }: { message: string; onRetry?: () => void }) {
  return (
    <Alert tone="bad" title="This page could not be loaded">
      <p>{message}</p>
      {onRetry && (
        <button onClick={onRetry} className="mt-2 font-semibold underline underline-offset-4">
          Try again
        </button>
      )}
    </Alert>
  );
}

export function Empty({ title, children, icon, action }: { title: string; children?: React.ReactNode; icon?: React.ReactNode; action?: React.ReactNode }) {
  return (
    <div className="flex flex-col items-center px-6 py-14 text-center">
      {icon && <span className="mb-4 grid size-12 place-items-center rounded-xl bg-slate-100 text-slate-500">{icon}</span>}
      <p className="font-display text-[0.98rem] font-bold text-ink">{title}</p>
      {children && <div className="mt-1.5 max-w-sm text-sm leading-relaxed text-slate-500">{children}</div>}
      {action && <div className="mt-5">{action}</div>}
    </div>
  );
}

/* ---------------------------------- Overlays ---------------------------------- */

export function Modal({ open, onClose, title, description, children, wide = false }: { open: boolean; onClose: () => void; title: string; description?: string; children: React.ReactNode; wide?: boolean }) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      window.removeEventListener("keydown", onKey);
      document.body.style.overflow = prev;
    };
  }, [open, onClose]);
  if (!open) return null;
  return (
    <div className="no-print fixed inset-0 z-[80] flex items-end justify-center bg-slate-950/50 p-0 backdrop-blur-[2px] sm:items-center sm:p-6" onMouseDown={onClose}>
      <div
        role="dialog"
        aria-modal="true"
        aria-label={title}
        onMouseDown={(e) => e.stopPropagation()}
        className={`flex max-h-[92dvh] w-full flex-col overflow-hidden rounded-t-2xl bg-white shadow-2xl sm:rounded-2xl ${wide ? "sm:max-w-2xl" : "sm:max-w-lg"}`}
      >
        <div className="flex items-start justify-between gap-4 border-b border-slate-100 px-6 py-5">
          <div>
            <h2 className="font-display text-lg font-bold text-ink">{title}</h2>
            {description && <p className="mt-1 text-sm text-slate-500">{description}</p>}
          </div>
          <button onClick={onClose} aria-label="Close" className="-mr-2 grid size-9 shrink-0 place-items-center rounded-lg text-slate-400 hover:bg-slate-100 hover:text-ink">
            <X className="size-[18px]" />
          </button>
        </div>
        <div className="overflow-y-auto px-6 py-5">{children}</div>
      </div>
    </div>
  );
}

/* ---------------------------------- Tables and toolbars ---------------------------------- */

export function Table({ children }: { children: React.ReactNode }) {
  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[680px] border-collapse [&_tbody_tr]:transition-colors [&_tbody_tr:hover]:bg-slate-50/80 [&_thead]:border-b [&_thead]:border-slate-200 [&_thead]:bg-slate-50/80">{children}</table>
    </div>
  );
}

/** Filter bar above a table: search box on the left, filters on the right. */
export function Toolbar({ children }: { children: React.ReactNode }) {
  return <div className="no-print flex flex-wrap items-center gap-3 border-b border-slate-100 px-4 py-3.5">{children}</div>;
}

export function TableFooter({ children }: { children: React.ReactNode }) {
  return <div className="border-t border-slate-100 px-4 py-3 text-xs text-slate-500">{children}</div>;
}

/** Label/value pairs, e.g. truck details. */
export function DetailList({ items }: { items: { label: string; value: React.ReactNode }[] }) {
  return (
    <dl className="grid gap-x-6 gap-y-5 sm:grid-cols-2 lg:grid-cols-3">
      {items.map((i) => (
        <div key={i.label} className="min-w-0">
          <dt className="text-xs font-medium text-slate-500">{i.label}</dt>
          <dd className="mt-1 truncate text-sm font-semibold text-ink">{i.value || "—"}</dd>
        </div>
      ))}
    </dl>
  );
}
