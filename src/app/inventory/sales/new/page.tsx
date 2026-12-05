"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Footprints, Loader2, Truck } from "lucide-react";
import { useInv } from "@/components/inventory/InventoryShell";
import { AgentField, agentNames, normaliseAgent } from "@/components/inventory/AgentField";
import { Alert, Card, CheckCard, ErrorBox, Field, Loading, PageHeader, btnGhost, btnSun, inputCls } from "@/components/inventory/ui";
import { inv } from "@/lib/inventory/client";
import { errorMessage, useQuery } from "@/lib/inventory/hooks";
import { fetchCustomers, fetchInvoice, fetchStock } from "@/lib/inventory/queries";
import { formatNaira, localToIso, nowLocal, productTitle } from "@/lib/inventory/format";
import { categories, categoryLabel, paymentLabel, type Invoice, type Sale } from "@/lib/inventory/types";

interface Line {
  product_id: string;
  qty: string;
  price: string;
}

const MAX_FILE = 5 * 1024 * 1024;

export default function NewSalePage() {
  const { can } = useInv();
  const router = useRouter();
  const { data, error, loading, reload } = useQuery(async () => {
    const [stock, customers] = await Promise.all([fetchStock(), fetchCustomers()]);
    return { stock, customers };
  }, "new-sale");

  const [customerId, setCustomerId] = useState("");
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [saveCustomer, setSaveCustomer] = useState(true);
  const [agent, setAgent] = useState("");
  const [soldAt, setSoldAt] = useState(nowLocal());
  const [lines, setLines] = useState<Line[]>([]);
  const [method, setMethod] = useState<Sale["payment_method"]>("transfer");
  const [reference, setReference] = useState("");
  const [paid, setPaid] = useState("");
  const [onFoot, setOnFoot] = useState(false);
  const [plate, setPlate] = useState("");
  const [collector, setCollector] = useState("");
  const [collectorPhone, setCollectorPhone] = useState("");
  const [goodCondition, setGoodCondition] = useState(true);
  const [goodsNotes, setGoodsNotes] = useState("");
  const [files, setFiles] = useState<File[]>([]);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  // When opened from an invoice ("Customer paid: record sale"), the customer and goods are filled in.
  const [fromInvoice, setFromInvoice] = useState<Invoice | null>(null);

  useEffect(() => {
    const invoiceId = new URLSearchParams(window.location.search).get("invoice");
    if (!invoiceId) return;
    fetchInvoice(invoiceId)
      .then((v) => {
        if (!v || v.status !== "open") return;
        setFromInvoice(v);
        setCustomerId(v.customer_id ?? "");
        setName(v.customer_name);
        setPhone(v.customer_phone ?? "");
        setReference(v.invoice_no);
        setLines(v.items.map((i) => ({ product_id: i.product_id, qty: String(i.qty), price: String(i.unit_price) })));
      })
      .catch(() => undefined);
  }, []);

  const agents = useMemo(() => agentNames(data?.customers ?? []), [data]);
  const stockById = useMemo(() => new Map((data?.stock ?? []).map((s) => [s.product_id, s])), [data]);
  const total = lines.reduce((a, l) => a + (Number(l.qty) || 0) * (Number(l.price) || 0), 0);

  if (!can.sell) return <Alert tone="warn" title="Not available for your role">Only Aba staff or an administrator can record sales.</Alert>;
  if (loading && !data) return <Loading />;
  if (error || !data) return <ErrorBox message={error ?? "No data"} onRetry={reload} />;

  const sellable = data.stock.filter((s) => s.active);
  const inStock = sellable.filter((p) => p.on_hand > 0);
  const outCount = sellable.length - inStock.length;
  const groups = categories.map((c) => ({ cat: c, items: inStock.filter((p) => p.category === c) })).filter((g) => g.items.length > 0);
  const updateLine = (productId: string, patch: Partial<Line>) => setLines((ls) => ls.map((l) => (l.product_id === productId ? { ...l, ...patch } : l)));

  function pickCustomer(id: string) {
    setCustomerId(id);
    const c = data?.customers.find((x) => x.id === id);
    if (c) {
      setName(c.name);
      setPhone(c.phone ?? "");
    }
  }

  /** Tick or untick a product. Ticking adds it with quantity 1 at its list price. */
  function toggle(productId: string) {
    setLines((ls) => {
      if (ls.some((l) => l.product_id === productId)) return ls.filter((l) => l.product_id !== productId);
      const p = stockById.get(productId);
      return [...ls, { product_id: productId, qty: "1", price: p ? String(p.unit_price) : "" }];
    });
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setErr(null);
    const items = lines.filter((l) => l.product_id);
    if (!name.trim()) return setErr("Enter the customer name.");
    if (items.length === 0) return setErr("Add at least one product.");
    const ids = items.map((l) => l.product_id);
    if (new Set(ids).size !== ids.length) return setErr("A product appears twice. Combine the quantities into one line.");
    for (const l of items) {
      const q = Number(l.qty);
      const s = stockById.get(l.product_id);
      if (!Number.isInteger(q) || q < 1) return setErr("Every quantity must be a whole number of at least 1.");
      if (s && q > s.on_hand) return setErr(`Only ${s.on_hand} of ${s.name} in stock, but ${q} requested.`);
      if (!(Number(l.price) >= 0) || l.price === "") return setErr("Enter a price for every product.");
    }
    if (!onFoot && !plate.trim()) return setErr("Enter the vehicle number that came for the goods, or tick “Came on foot”.");
    const tooBig = files.find((f) => f.size > MAX_FILE);
    if (tooBig) return setErr(`${tooBig.name} is larger than 5 MB.`);

    setBusy(true);
    try {
      const { data: saleId, error: rpcErr } = await inv().rpc("inv_create_sale", {
        p: {
          customer_id: customerId || null,
          customer_name: name,
          customer_phone: phone,
          save_customer: !customerId && saveCustomer,
          agent: customerId ? null : normaliseAgent(agent, agents) || null,
          sold_at: localToIso(soldAt),
          payment_method: method,
          payment_reference: reference,
          amount_paid: paid === "" ? total : Number(paid),
          vehicle_plate: onFoot ? "" : plate,
          collected_on_foot: onFoot,
          collector_name: collector,
          collector_phone: collectorPhone,
          goods_condition_ok: goodCondition,
          goods_notes: goodsNotes,
          items: items.map((l) => ({ product_id: l.product_id, qty: Number(l.qty), unit_price: Number(l.price) })),
        },
      });
      if (rpcErr) throw new Error(rpcErr.message);

      // Link the paid invoice to this receipt. The sale is already saved, so a failure here is not fatal.
      if (fromInvoice) await inv().rpc("inv_set_invoice_status", { p_id: fromInvoice.id, p_status: "paid", p_sale_id: saleId });

      // The sale is saved. Attaching files is a separate step, so a failure here must not lose the sale.
      let uploadProblem = false;
      for (const f of files) {
        const path = `${saleId as string}/${Date.now()}-${f.name.replace(/[^\w.\-]+/g, "_")}`;
        const up = await inv().storage.from("inv-receipts").upload(path, f, { contentType: f.type });
        if (up.error) {
          uploadProblem = true;
          continue;
        }
        const ins = await inv().from("inv_receipt_files").insert({ sale_id: saleId, storage_path: path, file_name: f.name, content_type: f.type });
        if (ins.error) uploadProblem = true;
      }
      router.push(`/inventory/sales/${saleId as string}?new=1${uploadProblem ? "&upload=failed" : ""}`);
    } catch (e2) {
      setErr(errorMessage(e2));
      setBusy(false);
    }
  }

  const lineCount = lines.filter((l) => l.product_id).length;
  const units = lines.reduce((a, l) => a + (l.product_id ? Number(l.qty) || 0 : 0), 0);
  const paidNum = paid === "" ? total : Number(paid) || 0;
  const balance = Math.max(0, total - paidNum);

  return (
    <>
      <PageHeader title="Record a sale" subtitle="Stock goes down automatically, a numbered receipt is created, and Lagos can see it." back={{ href: "/inventory/sales", label: "Sales & receipts" }} />
      {fromInvoice && <div className="mb-5"><Alert tone="info" title={`From invoice ${fromInvoice.invoice_no}`}>The customer and goods are filled in from the invoice. Check the quantities, add the vehicle details and save. The invoice will be marked paid.</Alert></div>}
      <form onSubmit={submit} className="grid items-start gap-6 xl:grid-cols-[minmax(0,1fr)_380px]">
        <div className="space-y-6">
          <Card title="1. Customer" subtitle="Pick a saved customer or type a new one">
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Saved customer" className="sm:col-span-2">
                <select className={inputCls} value={customerId} onChange={(e) => pickCustomer(e.target.value)}>
                  <option value="">New customer</option>
                  {data.customers.map((c) => <option key={c.id} value={c.id}>{c.name}{c.phone ? ` · ${c.phone}` : ""}</option>)}
                </select>
              </Field>
              <Field label="Customer name"><input className={inputCls} required value={name} onChange={(e) => setName(e.target.value)} disabled={Boolean(customerId)} placeholder="Full name or company" /></Field>
              <Field label="Phone" optional><input className={inputCls} type="tel" value={phone} onChange={(e) => setPhone(e.target.value)} disabled={Boolean(customerId)} placeholder="0803 000 0000" /></Field>
              <Field label="Date and time of sale"><input type="datetime-local" className={inputCls} value={soldAt} onChange={(e) => setSoldAt(e.target.value)} /></Field>
              {!customerId && (
                <label className="flex items-center gap-2.5 self-end pb-3 text-sm text-slate-600">
                  <input type="checkbox" className="size-4 accent-brand" checked={saveCustomer} onChange={(e) => setSaveCustomer(e.target.checked)} /> Save this customer for next time
                </label>
              )}
              {customerId ? (
                <p className="text-sm text-slate-600 sm:col-span-2">Agent: {data.customers.find((c) => c.id === customerId)?.agent?.trim() || <span className="text-slate-400">none (came on their own)</span>}</p>
              ) : (
                saveCustomer && <AgentField value={agent} onChange={setAgent} agents={agents} className="sm:col-span-2" />
              )}
            </div>
          </Card>

          <Card
            title="2. Goods sold"
            subtitle="Tick everything the customer is buying and enter how many. It all goes on one sale, one payment and one receipt."
            action={lines.length > 0 ? <span className="rounded-md bg-blue-50 px-2 py-1 text-xs font-semibold text-brand">{lines.length} selected</span> : undefined}
          >
            {inStock.length === 0 && <Alert tone="warn" title="Nothing in stock">Acknowledge a shipment from Lagos first.</Alert>}
            <div className="space-y-6">
              {groups.map((g) => (
                <div key={g.cat}>
                  <p className="mb-2 text-[11px] font-semibold uppercase tracking-[0.1em] text-slate-500">{categoryLabel[g.cat]}</p>
                  <div className="divide-y divide-slate-100 overflow-hidden rounded-lg border border-slate-200">
                    {g.items.map((p) => {
                      const line = lines.find((l) => l.product_id === p.product_id);
                      const over = Boolean(line && Number(line.qty) > p.on_hand);
                      const lineTotal = line ? (Number(line.qty) || 0) * (Number(line.price) || 0) : 0;
                      return (
                        <div key={p.product_id} className={`grid items-center gap-3 px-3 py-2.5 transition md:grid-cols-[minmax(0,1fr)_96px_150px_120px] ${line ? "bg-blue-50/50" : "hover:bg-slate-50"}`}>
                          <label className="flex min-w-0 cursor-pointer items-center gap-3">
                            <input type="checkbox" className="size-[18px] shrink-0 accent-brand" checked={Boolean(line)} onChange={() => toggle(p.product_id)} />
                            <span className="min-w-0">
                              <span className="block truncate text-sm font-semibold text-ink">{productTitle(p)}</span>
                              <span className={`block text-xs ${over ? "font-semibold text-red-600" : "text-slate-500"}`}>
                                {over ? `Only ${p.on_hand} in stock` : `${p.on_hand} in stock · ${formatNaira(p.unit_price)}`}
                              </span>
                            </span>
                          </label>
                          {line ? (
                            <>
                              <input type="number" min={1} max={p.on_hand} step={1} className={`${inputCls} ${over ? "border-red-300 focus:border-red-400 focus:ring-red-100" : ""}`} value={line.qty} onChange={(e) => updateLine(p.product_id, { qty: e.target.value })} aria-label={`Quantity of ${p.name}`} placeholder="Qty" />
                              <input type="number" min={0} step="any" className={inputCls} value={line.price} onChange={(e) => updateLine(p.product_id, { price: e.target.value })} aria-label={`Unit price of ${p.name}`} placeholder="Unit price ₦" />
                              <p className="text-right text-sm font-semibold tabular-nums text-ink">{formatNaira(lineTotal)}</p>
                            </>
                          ) : (
                            <span className="hidden text-right text-xs text-slate-400 md:col-span-3 md:block">Tick to add</span>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>
              ))}
            </div>
            {outCount > 0 && <p className="mt-4 text-xs text-slate-500">{outCount} product{outCount === 1 ? " is" : "s are"} out of stock and not shown.</p>}
          </Card>

          <Card title="3. Collection of goods" subtitle="Who took the goods away, and in what">
            <div className="grid gap-3 sm:grid-cols-2">
              {[
                { foot: false, icon: Truck, title: "Came with a vehicle", text: "Record the vehicle number" },
                { foot: true, icon: Footprints, title: "Came on foot", text: "No vehicle used" },
              ].map((o) => (
                <button key={o.title} type="button" onClick={() => setOnFoot(o.foot)} aria-pressed={onFoot === o.foot} className={`flex items-center gap-3 rounded-lg border p-4 text-left transition ${onFoot === o.foot ? "border-brand bg-blue-50/60 ring-4 ring-brand/10" : "border-slate-200 hover:bg-slate-50"}`}>
                  <span className={`grid size-10 place-items-center rounded-lg ${onFoot === o.foot ? "bg-brand text-white" : "bg-slate-100 text-slate-500"}`}><o.icon className="size-5" /></span>
                  <span><span className="block text-sm font-semibold text-ink">{o.title}</span><span className="block text-xs text-slate-500">{o.text}</span></span>
                </button>
              ))}
            </div>
            <div className="mt-5 grid gap-4 sm:grid-cols-3">
              {!onFoot && <Field label="Vehicle number"><input className={`${inputCls} uppercase`} value={plate} onChange={(e) => setPlate(e.target.value)} placeholder="ABC-123-XY" /></Field>}
              <Field label="Collected by" optional><input className={inputCls} value={collector} onChange={(e) => setCollector(e.target.value)} placeholder="Name" /></Field>
              <Field label="Collector phone" optional><input className={inputCls} type="tel" value={collectorPhone} onChange={(e) => setCollectorPhone(e.target.value)} /></Field>
            </div>
            <div className="mt-5 space-y-3">
              <CheckCard checked={goodCondition} onChange={setGoodCondition} title="Goods left the store in good condition" description="Untick and describe the problem if anything was damaged or short." />
              {!goodCondition && <Field label="What was wrong?"><input className={inputCls} value={goodsNotes} onChange={(e) => setGoodsNotes(e.target.value)} /></Field>}
            </div>
          </Card>
        </div>

        <aside className="space-y-4 xl:sticky xl:top-24">
          <Card title="Order summary">
            <dl className="space-y-2.5 text-sm">
              <div className="flex justify-between"><dt className="text-slate-500">Products</dt><dd className="font-medium tabular-nums">{lineCount}</dd></div>
              <div className="flex justify-between"><dt className="text-slate-500">Units</dt><dd className="font-medium tabular-nums">{units}</dd></div>
            </dl>
            <div className="my-4 border-t border-dashed border-slate-200" />
            <div className="flex items-baseline justify-between">
              <span className="text-sm font-semibold text-ink">Total</span>
              <span className="font-display text-[1.75rem] font-extrabold tracking-tight tabular-nums text-ink">{formatNaira(total)}</span>
            </div>

            <div className="mt-6 space-y-4">
              <Field label="Payment method">
                <select className={inputCls} value={method} onChange={(e) => setMethod(e.target.value as Sale["payment_method"])}>{Object.entries(paymentLabel).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select>
              </Field>
              <Field label="Reference / teller no." optional><input className={inputCls} value={reference} onChange={(e) => setReference(e.target.value)} /></Field>
              <Field label="Amount paid (₦)" hint="Leave empty if paid in full"><input type="number" min={0} step="any" className={inputCls} value={paid} onChange={(e) => setPaid(e.target.value)} placeholder={String(total)} /></Field>
              {balance > 0 && <p className="rounded-lg bg-amber-50 px-3 py-2 text-sm font-medium text-amber-800">Balance owing: {formatNaira(balance)}</p>}
              <Field label="Receipt or proof of payment" optional hint="Photo or PDF, up to 5 MB each. Lagos can open it.">
                <input type="file" multiple accept="image/jpeg,image/png,image/webp,application/pdf" className="block w-full text-sm text-slate-500 file:mr-3 file:h-9 file:cursor-pointer file:rounded-md file:border-0 file:bg-slate-100 file:px-3 file:text-sm file:font-semibold file:text-ink hover:file:bg-slate-200" onChange={(e) => setFiles(Array.from(e.target.files ?? []))} />
              </Field>
            </div>

            {err && <div className="mt-5"><Alert tone="bad">{err}</Alert></div>}
            <button className={`${btnSun} mt-6 h-11 w-full`} disabled={busy}>{busy && <Loader2 className="size-4 animate-spin" />} Save sale &amp; create receipt</button>
            <Link href="/inventory/sales" className={`${btnGhost} mt-2.5 w-full`}>Cancel</Link>
          </Card>
          <p className="px-1 text-xs leading-relaxed text-slate-500">Saving checks stock in Aba. Selling more than is in stock is blocked, and every sale is recorded in the audit log.</p>
        </aside>
      </form>
    </>
  );
}
