"use client";

import { useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { Ban, MessageCircle, Printer, ShoppingCart } from "lucide-react";
import { useInv } from "@/components/inventory/InventoryShell";
import { Alert, ErrorBox, Loading, PageHeader, Spinner, btnGhost, btnSun } from "@/components/inventory/ui";
import { inv } from "@/lib/inventory/client";
import { errorMessage, useQuery } from "@/lib/inventory/hooks";
import { fetchInvoice } from "@/lib/inventory/queries";
import { fetchInvoiceSettings, type InvoiceSettings } from "@/lib/inventory/settings";
import { whatsappLink } from "@/lib/inventory/whatsapp";
import { formatDate, formatNaira, formatNumber, nairaInWords } from "@/lib/inventory/format";
import { invoiceStatusLabel, type Invoice } from "@/lib/inventory/types";

export default function InvoicePage() {
  const { id } = useParams<{ id: string }>();
  const { can } = useInv();
  const { data, error, loading, reload } = useQuery(async () => {
    const [invoice, settings] = await Promise.all([fetchInvoice(id), fetchInvoiceSettings()]);
    return { invoice, settings };
  }, `invoice-${id}`);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  if (loading && !data) return <Loading />;
  if (error || !data) return <ErrorBox message={error ?? "No data"} onRetry={reload} />;
  const { invoice: v, settings } = data;
  if (!v) return <Alert tone="warn" title="Invoice not found"><Link className="font-semibold underline" href="/inventory/invoices">Back to invoices</Link></Alert>;

  async function cancel() {
    if (!v || !window.confirm(`Cancel invoice ${v.invoice_no}? The customer should no longer pay against it.`)) return;
    setBusy(true);
    setErr(null);
    const { error: e } = await inv().rpc("inv_set_invoice_status", { p_id: v.id, p_status: "cancelled" });
    if (e) setErr(errorMessage(new Error(e.message)));
    setBusy(false);
    reload();
  }

  const banks = settings.banks.filter((b) => b.number);
  const message = whatsappText(v, settings);

  return (
    <>
      <PageHeader
        back={{ href: "/inventory/invoices", label: "Invoices" }}
        eyebrow="Proforma invoice"
        title={v.invoice_no}
        subtitle={`${v.customer_name} · ${formatNaira(v.total)} · ${invoiceStatusLabel[v.status]}`}
        actions={
          <>
            <button className={btnGhost} onClick={() => window.print()}><Printer className="size-4" /> Print / save PDF</button>
            {v.customer_phone && (
              <a href={whatsappLink(v.customer_phone, message)} target="_blank" rel="noopener noreferrer" className={`${btnGhost} text-[#178f4a]`}>
                <MessageCircle className="size-4" /> Send to customer
              </a>
            )}
            {can.sell && v.status === "open" && <Link href={`/inventory/sales/new?invoice=${v.id}`} className={btnSun}><ShoppingCart className="size-4" /> Customer paid: record sale</Link>}
            {can.sell && v.status === "open" && <button className={btnGhost} onClick={cancel} disabled={busy}>{busy ? <Spinner /> : <Ban className="size-4" />} Cancel invoice</button>}
          </>
        }
      />

      {v.status === "paid" && (
        <div className="no-print mb-5"><Alert tone="ok" title="Paid">The sale was recorded{v.sale_id ? <> — <Link className="font-semibold underline" href={`/inventory/sales/${v.sale_id}`}>open the receipt</Link></> : null}.</Alert></div>
      )}
      {v.status === "cancelled" && <div className="no-print mb-5"><Alert tone="bad" title="This invoice was cancelled">It should not be paid.</Alert></div>}
      {err && <div className="no-print mb-5"><Alert tone="bad">{err}</Alert></div>}

      <article className="mx-auto max-w-[820px] rounded-2xl bg-white p-6 text-[13px] text-ink shadow-card ring-1 ring-slate-200 sm:p-10 print:max-w-none print:p-0 print:shadow-none print:ring-0">
        <header className="flex flex-wrap items-start justify-between gap-4 border-b-[3px] border-amber-500 pb-4">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/images/brand/logo.png" alt="Africell Energy Solar" className="h-14 w-auto" />
          <div className="text-right leading-relaxed text-slate-600">
            <p className="text-[15px] font-bold text-ink">Africell Energy Solar – Aba Branch</p>
            <p>{settings.address}</p>
            <p>Tel / WhatsApp: {settings.phone}</p>
            {settings.email && <p>{settings.email}</p>}
          </div>
        </header>

        <h2 className="mt-6 font-display text-2xl font-extrabold tracking-wide">PROFORMA INVOICE</h2>
        <p className="text-slate-500">Price offer for the goods below. This is not a receipt; a sales receipt is issued after payment.</p>

        <section className="mt-5 grid gap-4 sm:grid-cols-2 print:grid-cols-2">
          <div className="rounded-lg border border-slate-200 p-4">
            <p className="mb-2 text-[10.5px] font-semibold uppercase tracking-[0.12em] text-slate-500">Bill to</p>
            <p className="text-[15px] font-bold">{v.customer_name}</p>
            <p className="text-slate-600">Phone: {v.customer_phone || <span className="inline-block w-48 border-b border-slate-400" />}</p>
            <p className="text-slate-600">Address: {v.customer_address || <span className="inline-block w-48 border-b border-slate-400" />}</p>
          </div>
          <div className="rounded-lg border border-slate-200 p-4">
            <p className="mb-2 text-[10.5px] font-semibold uppercase tracking-[0.12em] text-slate-500">Invoice details</p>
            <dl className="grid grid-cols-[100px_1fr] gap-y-1">
              <dt className="text-slate-500">Invoice no.</dt><dd className="font-bold">{v.invoice_no}</dd>
              <dt className="text-slate-500">Date</dt><dd>{formatDate(v.issued_on)}</dd>
              {v.valid_until && <><dt className="text-slate-500">Valid until</dt><dd>{formatDate(v.valid_until)}</dd></>}
              <dt className="text-slate-500">Branch</dt><dd>Aba</dd>
            </dl>
          </div>
        </section>

        <table className="mt-6 w-full border-collapse">
          <thead>
            <tr className="bg-[#0a1628] text-left text-[11px] uppercase tracking-[0.08em] text-white print:[print-color-adjust:exact]">
              <th className="px-3 py-2.5">#</th><th className="px-3 py-2.5">Description</th><th className="px-3 py-2.5 text-right">Qty (pcs)</th><th className="px-3 py-2.5 text-right">Unit price</th><th className="px-3 py-2.5 text-right">Amount</th>
            </tr>
          </thead>
          <tbody>
            {v.items.map((i, k) => (
              <tr key={i.id} className="border-b border-slate-200">
                <td className="px-3 py-3">{k + 1}</td>
                <td className="px-3 py-3 font-semibold">{i.product_name}{/solar panel/i.test(i.product_name) && i.qty % 2 === 0 && <span className="block text-xs font-normal text-slate-500">{formatNumber(i.qty / 2)} cartons × 2 pieces</span>}</td>
                <td className="px-3 py-3 text-right tabular-nums">{formatNumber(i.qty)}</td>
                <td className="px-3 py-3 text-right tabular-nums">{formatNaira(i.unit_price)}</td>
                <td className="px-3 py-3 text-right font-bold tabular-nums">{formatNaira(i.line_total)}</td>
              </tr>
            ))}
          </tbody>
        </table>

        <div className="ml-auto mt-3 w-full max-w-[300px] space-y-1">
          <div className="flex justify-between px-3 py-1"><span>Subtotal</span><span className="tabular-nums">{formatNaira(v.total)}</span></div>
          <div className="flex justify-between gap-4 px-3 py-1"><span>Delivery</span><span className="text-right">{v.delivery || "Pickup at Aba store"}</span></div>
          <div className="flex justify-between rounded-md bg-amber-100 px-3 py-2 text-base font-extrabold print:[print-color-adjust:exact]"><span>TOTAL</span><span className="tabular-nums">{formatNaira(v.total)}</span></div>
        </div>
        <p className="mt-3 italic text-slate-600">Amount in words: {nairaInWords(v.total)}.</p>
        {v.notes && <p className="mt-2 text-slate-700"><b>Note:</b> {v.notes}</p>}

        {banks.length > 0 && (
          <section className="mt-5 rounded-lg border border-slate-200 p-4">
            <p className="mb-2 text-[10.5px] font-semibold uppercase tracking-[0.12em] text-slate-500">Payment details{banks.length > 1 ? " – pay into either account" : ""}</p>
            <div className="grid gap-4 sm:grid-cols-2 print:grid-cols-2">
              {banks.map((b) => (
                <div key={b.number} className="leading-relaxed">
                  <p className="font-bold">{b.bank}</p>
                  <p>Account no: <b className="text-[15px] tracking-wide">{b.number}</b></p>
                  <p>Account name: {b.name}</p>
                </div>
              ))}
            </div>
            <p className="mt-2 text-xs text-slate-500">Please use the invoice number {v.invoice_no} as the payment reference and send proof of payment on WhatsApp.</p>
          </section>
        )}

        <ol className="mt-5 list-decimal space-y-0.5 pl-5 text-xs text-slate-600">
          <li>Prices are valid until the date above and subject to stock availability.</li>
          <li>Goods are released after full payment is confirmed.</li>
          <li>Goods should be checked at the point of collection; the collector signs the waybill.</li>
        </ol>

        <div className="mt-12 grid grid-cols-2 gap-14 text-xs text-slate-500">
          <p className="border-t border-slate-400 pt-1">Customer signature &amp; date</p>
          <p className="border-t border-slate-400 pt-1">For Africell Energy Solar – Aba</p>
        </div>
      </article>
    </>
  );
}

function whatsappText(v: Invoice, s: InvoiceSettings): string {
  const lines = [
    `*Africell Energy Solar – Aba*`,
    `Proforma invoice *${v.invoice_no}* for ${v.customer_name}`,
    "",
    ...v.items.map((i) => `• ${i.qty} × ${i.product_name} @ ${formatNaira(i.unit_price)} = ${formatNaira(i.line_total)}`),
    "",
    `*Total: ${formatNaira(v.total)}*`,
    v.valid_until ? `Valid until ${formatDate(v.valid_until)}.` : "",
    "",
    "Pay into:",
    ...s.banks.filter((b) => b.number).map((b) => `${b.bank} ${b.number} (${b.name})`),
    "",
    `Please use ${v.invoice_no} as the payment reference and send proof of payment here. Thank you.`,
  ];
  return lines.filter((l, i, a) => !(l === "" && a[i - 1] === "")).join("\n");
}
