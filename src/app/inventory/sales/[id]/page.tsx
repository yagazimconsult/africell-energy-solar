"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { Ban, FileText, Footprints, Loader2, MessageCircle, Paperclip, Printer, Truck } from "lucide-react";
import { useInv } from "@/components/inventory/InventoryShell";
import { Alert, Badge, Card, ErrorBox, Field, Loading, Modal, PageHeader, btnDanger, btnGhost, btnPrimary, inputCls } from "@/components/inventory/ui";
import { inv } from "@/lib/inventory/client";
import { errorMessage, useQuery } from "@/lib/inventory/hooks";
import { fetchProducts, fetchProfiles, fetchSale, nameMap } from "@/lib/inventory/queries";
import { fetchLagosContact } from "@/lib/inventory/settings";
import { saleMessages, whatsappLink } from "@/lib/inventory/whatsapp";
import { formatDateTime, formatNaira } from "@/lib/inventory/format";
import { paymentLabel, type ReceiptFile } from "@/lib/inventory/types";
import { site } from "@/config/site";

export default function SaleDetailPage() {
  const { id } = useParams<{ id: string }>();
  const { can, isAdmin } = useInv();
  const { data, error, loading, reload } = useQuery(async () => {
    const [sale, profiles, products, lagos] = await Promise.all([fetchSale(id), fetchProfiles(), fetchProducts(), fetchLagosContact()]);
    return { sale, names: nameMap(profiles), products: new Map(products.map((p) => [p.id, p])), lagos };
  }, `sale-${id}`);
  const [voidOpen, setVoidOpen] = useState(false);
  const [uploadFailed, setUploadFailed] = useState(false);
  const [justSaved, setJustSaved] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [fileErr, setFileErr] = useState<string | null>(null);

  useEffect(() => {
    const q = new URLSearchParams(window.location.search);
    setUploadFailed(q.get("upload") === "failed");
    setJustSaved(q.get("new") === "1");
  }, []);

  if (loading && !data) return <Loading />;
  if (error || !data) return <ErrorBox message={error ?? "No data"} onRetry={reload} />;
  const { sale: s, names, products, lagos } = data;
  if (!s) return <Alert tone="warn" title="Sale not found"><Link className="font-semibold underline" href="/inventory/sales">Back to sales</Link></Alert>;

  const balance = Number(s.total) - Number(s.amount_paid);
  // Two separate WhatsApp messages: English first, then Chinese.
  const msgs = saleMessages(s, products);
  const waCls = "inline-flex h-10 items-center justify-center gap-2 whitespace-nowrap rounded-lg px-4 text-sm font-semibold shadow-sm transition";
  const waButton = (
    <span className="inline-flex flex-wrap items-center gap-2" title={`Send to ${lagos.name} on WhatsApp`}>
      <a href={whatsappLink(lagos.phone, msgs.en)} target="_blank" rel="noopener noreferrer" className={`${waCls} bg-[#1faa59] text-white hover:bg-[#178f4a]`}>
        <MessageCircle className="size-4" /> 1. Send English to {lagos.name}
      </a>
      <a href={whatsappLink(lagos.phone, msgs.zh)} target="_blank" rel="noopener noreferrer" className={`${waCls} border border-[#1faa59] bg-white text-[#178f4a] hover:bg-emerald-50`}>
        <MessageCircle className="size-4" /> 2. Send Chinese 中文
      </a>
    </span>
  );

  async function openFile(f: ReceiptFile) {
    const { data: signed, error: e } = await inv().storage.from("inv-receipts").createSignedUrl(f.storage_path, 300);
    if (e || !signed) return setFileErr(e?.message ?? "Could not open the file.");
    window.open(signed.signedUrl, "_blank", "noopener,noreferrer");
  }

  async function addFiles(list: FileList | null) {
    if (!list || list.length === 0 || !s) return;
    setUploading(true);
    setFileErr(null);
    for (const f of Array.from(list)) {
      if (f.size > 5 * 1024 * 1024) {
        setFileErr(`${f.name} is larger than 5 MB.`);
        continue;
      }
      const path = `${s.id}/${Date.now()}-${f.name.replace(/[^\w.\-]+/g, "_")}`;
      const up = await inv().storage.from("inv-receipts").upload(path, f, { contentType: f.type });
      if (up.error) {
        setFileErr(up.error.message);
        continue;
      }
      const ins = await inv().from("inv_receipt_files").insert({ sale_id: s.id, storage_path: path, file_name: f.name, content_type: f.type });
      if (ins.error) setFileErr(ins.error.message);
    }
    setUploading(false);
    reload();
  }

  return (
    <>
      <PageHeader
        back={{ href: "/inventory/sales", label: "All sales" }}
        eyebrow="Sales receipt"
        title={s.receipt_no}
        subtitle={`${s.customer_name} · ${formatDateTime(s.sold_at)}`}
        actions={
          <>
            {can.sell && waButton}
            <button className={btnGhost} onClick={() => window.print()}><Printer className="size-4" /> Print receipt</button>
            {isAdmin && s.status === "completed" && <button className={btnGhost} onClick={() => setVoidOpen(true)}><Ban className="size-4" /> Cancel sale</button>}
          </>
        }
      />

      {s.status === "void" && <div className="no-print mb-5"><Alert tone="bad" title="This sale was cancelled">Stock was returned. Reason: {s.void_reason ?? "not given"}. Cancelled {formatDateTime(s.voided_at)}.</Alert></div>}
      {justSaved && can.sell && (
        <div className="no-print mb-5 flex flex-wrap items-center justify-between gap-4 rounded-xl border border-emerald-200 bg-emerald-50/70 px-5 py-4">
          <div>
            <p className="font-display text-[0.95rem] font-bold text-emerald-900">Sale saved and stock updated</p>
            <p className="text-sm text-emerald-800">Send it to {lagos.name} in Lagos: first the English message, then the Chinese one. WhatsApp opens with each message ready; press Send.</p>
          </div>
          {waButton}
        </div>
      )}
      {uploadFailed && <div className="no-print mb-5"><Alert tone="warn" title="Sale saved, but a file did not upload">You can attach the receipt or proof of payment again below.</Alert></div>}

      <div className="grid gap-6 lg:grid-cols-3">
        {/* The printable receipt */}
        <article className="rounded-2xl bg-white p-6 shadow-card ring-1 ring-slate-200 sm:p-8 lg:col-span-2 print:shadow-none print:ring-0">
          <header className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-200 pb-5">
            <div>
              <p className="font-display text-xl font-extrabold text-ink">{site.name}</p>
              <p className="text-sm font-semibold uppercase tracking-[0.14em] text-sun-2">Aba branch · Sales receipt</p>
            </div>
            <div className="text-right text-sm">
              <p className="font-display text-lg font-bold">{s.receipt_no}</p>
              <p className="text-slate-500">{formatDateTime(s.sold_at)}</p>
              {s.status === "void" && <Badge tone="bad">Cancelled</Badge>}
            </div>
          </header>

          <section className="grid gap-5 border-b border-slate-200 py-5 text-sm sm:grid-cols-2">
            <div>
              <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">Customer</p>
              <p className="mt-1 text-base font-bold">{s.customer_name}</p>
              {s.customer_phone && <p className="text-slate-500">{s.customer_phone}</p>}
            </div>
            <div>
              <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">Payment</p>
              <p className="mt-1 font-semibold">{paymentLabel[s.payment_method]}</p>
              {s.payment_reference && <p className="text-slate-500">Ref: {s.payment_reference}</p>}
            </div>
          </section>

          <table className="mt-5 w-full text-sm">
            <thead>
              <tr className="border-b border-slate-200 text-left text-xs uppercase tracking-wider text-slate-500">
                <th className="pb-2 font-semibold">Item</th><th className="pb-2 text-right font-semibold">Qty</th><th className="pb-2 text-right font-semibold">Unit price</th><th className="pb-2 text-right font-semibold">Amount</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {s.items.map((i) => (
                <tr key={i.id}><td className="py-3 font-medium">{i.product_name}</td><td className="py-3 text-right tabular-nums">{i.qty}</td><td className="py-3 text-right tabular-nums">{formatNaira(i.unit_price)}</td><td className="py-3 text-right font-semibold tabular-nums">{formatNaira(i.line_total)}</td></tr>
              ))}
            </tbody>
          </table>

          <dl className="mt-5 ml-auto max-w-xs space-y-2 text-sm">
            <div className="flex justify-between"><dt className="text-slate-500">Total</dt><dd className="font-display text-lg font-extrabold">{formatNaira(s.total)}</dd></div>
            <div className="flex justify-between"><dt className="text-slate-500">Amount paid</dt><dd className="font-semibold">{formatNaira(s.amount_paid)}</dd></div>
            {balance > 0 && <div className="flex justify-between text-amber-800"><dt>Balance owing</dt><dd className="font-bold">{formatNaira(balance)}</dd></div>}
          </dl>

          <section className="mt-6 rounded-xl bg-slate-50 p-4 text-sm">
            <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">Collection of goods</p>
            <p className="mt-1.5 flex flex-wrap items-center gap-x-4 gap-y-1">
              <span className="inline-flex items-center gap-1.5 font-semibold">{s.collected_on_foot ? <><Footprints className="size-4" /> Came on foot</> : <><Truck className="size-4" /> Vehicle {s.vehicle_plate}</>}</span>
              {s.collector_name && <span>Collected by <b>{s.collector_name}</b>{s.collector_phone ? ` (${s.collector_phone})` : ""}</span>}
            </p>
            <p className={`mt-1.5 font-semibold ${s.goods_condition_ok ? "text-emerald-700" : "text-red-700"}`}>
              {s.goods_condition_ok ? "Goods left the store in good condition." : `Condition issue: ${s.goods_notes ?? "see notes"}`}
            </p>
          </section>

          <footer className="mt-6 flex flex-wrap items-end justify-between gap-4 border-t border-slate-200 pt-4 text-xs text-slate-500">
            <span>Recorded by {s.recorded_by ? names.get(s.recorded_by) ?? "staff" : "staff"}. Thank you for your business.</span>
            <span className="grid grid-cols-2 gap-8"><span className="border-t border-slate-300 pt-1">Customer signature</span><span className="border-t border-slate-300 pt-1">Store signature</span></span>
          </footer>
        </article>

        <div className="no-print space-y-6">
          <Card title="Receipt & payment proof">
            {s.files.length === 0 ? <p className="text-sm text-slate-500">No file attached yet.</p> : (
              <ul className="space-y-2">
                {s.files.map((f) => (
                  <li key={f.id}>
                    <button onClick={() => openFile(f)} className="flex w-full items-center gap-2.5 rounded-xl border border-slate-200 px-3 py-2.5 text-left text-sm hover:bg-slate-50">
                      <FileText className="size-4 shrink-0 text-brand" /><span className="min-w-0 flex-1 truncate font-medium">{f.file_name ?? "File"}</span><span className="text-xs text-slate-500">Open</span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
            {fileErr && <div className="mt-3"><Alert tone="bad">{fileErr}</Alert></div>}
            {can.sell && s.status === "completed" && (
              <label className={`${btnPrimary} mt-4 w-full cursor-pointer`}>
                {uploading ? <Loader2 className="size-4 animate-spin" /> : <Paperclip className="size-4" />} Attach a file
                <input type="file" multiple accept="image/jpeg,image/png,image/webp,application/pdf" className="sr-only" disabled={uploading} onChange={(e) => { void addFiles(e.target.files); e.target.value = ""; }} />
              </label>
            )}
            <p className="mt-3 text-xs text-slate-500">Photos or PDFs up to 5 MB. Lagos can open these files.</p>
          </Card>
        </div>
      </div>

      {voidOpen && <VoidModal saleId={s.id} onClose={() => setVoidOpen(false)} onDone={() => { setVoidOpen(false); reload(); }} />}
    </>
  );
}

function VoidModal({ saleId, onClose, onDone }: { saleId: string; onClose: () => void; onDone: () => void }) {
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  async function save(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setErr(null);
    try {
      const { error } = await inv().rpc("inv_void_sale", { p_id: saleId, p_reason: reason });
      if (error) throw new Error(error.message);
      onDone();
    } catch (e2) {
      setErr(errorMessage(e2));
      setBusy(false);
    }
  }

  return (
    <Modal open onClose={onClose} title="Cancel this sale">
      <form onSubmit={save} className="space-y-4">
        <p className="text-sm text-slate-500">The items go back into stock and the receipt is marked cancelled. This is recorded in the audit log and cannot be undone.</p>
        <Field label="Reason"><input required className={inputCls} value={reason} onChange={(e) => setReason(e.target.value)} /></Field>
        {err && <Alert tone="bad">{err}</Alert>}
        <div className="flex gap-3">
          <button className={btnDanger} disabled={busy}>{busy && <Loader2 className="size-4 animate-spin" />} Cancel sale</button>
          <button type="button" className={btnGhost} onClick={onClose}>Keep sale</button>
        </div>
      </form>
    </Modal>
  );
}
