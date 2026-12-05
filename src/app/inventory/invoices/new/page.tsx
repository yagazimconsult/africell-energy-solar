"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Loader2 } from "lucide-react";
import { useInv } from "@/components/inventory/InventoryShell";
import { AgentField, agentNames, normaliseAgent } from "@/components/inventory/AgentField";
import { Alert, Card, ErrorBox, Field, Loading, PageHeader, btnGhost, btnSun, inputCls } from "@/components/inventory/ui";
import { inv } from "@/lib/inventory/client";
import { errorMessage, useQuery } from "@/lib/inventory/hooks";
import { fetchCustomers, fetchStock } from "@/lib/inventory/queries";
import { fetchInvoiceSettings } from "@/lib/inventory/settings";
import { formatNaira, nairaInWords, productTitle } from "@/lib/inventory/format";
import { categories, categoryLabel } from "@/lib/inventory/types";

interface Line {
  product_id: string;
  qty: string;
  price: string;
}

/** Today (or today + n days) as YYYY-MM-DD in the user's local time. */
function localDate(addDays = 0): string {
  const d = new Date();
  d.setDate(d.getDate() + addDays);
  d.setMinutes(d.getMinutes() - d.getTimezoneOffset());
  return d.toISOString().slice(0, 10);
}

export default function NewInvoicePage() {
  const { can } = useInv();
  const router = useRouter();
  const { data, error, loading, reload } = useQuery(async () => {
    const [stock, customers, settings] = await Promise.all([fetchStock(), fetchCustomers(), fetchInvoiceSettings()]);
    return { stock, customers, settings };
  }, "new-invoice");

  const [customerId, setCustomerId] = useState("");
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [address, setAddress] = useState("");
  const [saveCustomer, setSaveCustomer] = useState(true);
  const [agent, setAgent] = useState("");
  const [issuedOn, setIssuedOn] = useState(localDate());
  const [validUntil, setValidUntil] = useState<string | null>(null);
  const [notes, setNotes] = useState("");
  const [delivery, setDelivery] = useState("Pickup at Aba store");
  const [lines, setLines] = useState<Line[]>([]);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  const agents = useMemo(() => agentNames(data?.customers ?? []), [data]);
  const stockById = useMemo(() => new Map((data?.stock ?? []).map((s) => [s.product_id, s])), [data]);
  const total = lines.reduce((a, l) => a + (Number(l.qty) || 0) * (Number(l.price) || 0), 0);

  if (!can.sell) return <Alert tone="warn" title="Not available for your role">Only Aba staff or an administrator can make invoices.</Alert>;
  if (loading && !data) return <Loading />;
  if (error || !data) return <ErrorBox message={error ?? "No data"} onRetry={reload} />;

  const valid = validUntil ?? localDate(data.settings.validDays);
  const products = data.stock.filter((s) => s.active);
  const groups = categories.map((c) => ({ cat: c, items: products.filter((p) => p.category === c) })).filter((g) => g.items.length > 0);
  const updateLine = (id: string, patch: Partial<Line>) => setLines((ls) => ls.map((l) => (l.product_id === id ? { ...l, ...patch } : l)));

  function pickCustomer(id: string) {
    setCustomerId(id);
    const c = data?.customers.find((x) => x.id === id);
    setName(c?.name ?? "");
    setPhone(c?.phone ?? "");
    setAddress(c?.address ?? "");
  }

  function toggle(id: string) {
    setLines((ls) => {
      if (ls.some((l) => l.product_id === id)) return ls.filter((l) => l.product_id !== id);
      const p = stockById.get(id);
      return [...ls, { product_id: id, qty: "1", price: p ? String(p.unit_price) : "" }];
    });
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setErr(null);
    if (!name.trim()) return setErr("Enter the customer name.");
    if (lines.length === 0) return setErr("Tick at least one product.");
    for (const l of lines) {
      const q = Number(l.qty);
      if (!Number.isInteger(q) || q < 1) return setErr("Every quantity must be a whole number of at least 1.");
      if (l.price === "" || !(Number(l.price) >= 0)) return setErr("Enter a price for every product.");
    }
    setBusy(true);
    try {
      const { data: id, error: rpcErr } = await inv().rpc("inv_create_invoice", {
        p: {
          customer_id: customerId || null,
          customer_name: name,
          customer_phone: phone,
          customer_address: address,
          save_customer: !customerId && saveCustomer,
          agent: customerId ? null : normaliseAgent(agent, agents) || null,
          issued_on: issuedOn,
          valid_until: valid,
          notes,
          delivery,
          items: lines.map((l) => ({ product_id: l.product_id, qty: Number(l.qty), unit_price: Number(l.price) })),
        },
      });
      if (rpcErr) throw new Error(/inv_create_invoice|schema cache/i.test(rpcErr.message) ? "Invoices are not switched on yet. An administrator needs to run the invoices SQL in Supabase once." : rpcErr.message);
      router.push(`/inventory/invoices/${id as string}`);
    } catch (e2) {
      setErr(errorMessage(e2));
      setBusy(false);
    }
  }

  const short = lines.filter((l) => (stockById.get(l.product_id)?.on_hand ?? 0) < Number(l.qty));

  return (
    <>
      <PageHeader title="New invoice" subtitle="A price offer for the customer. Nothing leaves stock until the sale is recorded after payment." back={{ href: "/inventory/invoices", label: "Invoices" }} />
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
              <Field label="Customer name" hint="Type any name. It does not have to be a saved customer."><input className={inputCls} required value={name} onChange={(e) => setName(e.target.value)} placeholder="Full name or company" /></Field>
              <Field label="Phone" optional><input className={inputCls} type="tel" value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="0803 000 0000" /></Field>
              <Field label="Address" optional className="sm:col-span-2"><input className={inputCls} value={address} onChange={(e) => setAddress(e.target.value)} placeholder="Street, town" /></Field>
              {customerId ? (
                <p className="text-sm text-slate-600 sm:col-span-2">Agent: {data.customers.find((c) => c.id === customerId)?.agent?.trim() || <span className="text-slate-400">none (came on their own)</span>}</p>
              ) : (
                saveCustomer && <AgentField value={agent} onChange={setAgent} agents={agents} className="sm:col-span-2" />
              )}
              {!customerId && (
                <label className="flex items-center gap-2.5 text-sm text-slate-600 sm:col-span-2">
                  <input type="checkbox" className="size-4 accent-brand" checked={saveCustomer} onChange={(e) => setSaveCustomer(e.target.checked)} /> Save this customer for next time
                </label>
              )}
            </div>
          </Card>

          <Card title="2. Products" subtitle="Tick what the customer wants a price for and enter how many pieces." action={lines.length > 0 ? <span className="rounded-md bg-blue-50 px-2 py-1 text-xs font-semibold text-brand">{lines.length} selected</span> : undefined}>
            <div className="space-y-6">
              {groups.map((g) => (
                <div key={g.cat}>
                  <p className="mb-2 text-[11px] font-semibold uppercase tracking-[0.1em] text-slate-500">{categoryLabel[g.cat]}</p>
                  <div className="divide-y divide-slate-100 overflow-hidden rounded-lg border border-slate-200">
                    {g.items.map((p) => {
                      const line = lines.find((l) => l.product_id === p.product_id);
                      const over = Boolean(line && Number(line.qty) > p.on_hand);
                      return (
                        <div key={p.product_id} className={`grid items-center gap-3 px-3 py-2.5 md:grid-cols-[minmax(0,1fr)_96px_150px_120px] ${line ? "bg-blue-50/50" : "hover:bg-slate-50"}`}>
                          <label className="flex min-w-0 cursor-pointer items-center gap-3">
                            <input type="checkbox" className="size-[18px] shrink-0 accent-brand" checked={Boolean(line)} onChange={() => toggle(p.product_id)} />
                            <span className="min-w-0">
                              <span className="block truncate text-sm font-semibold text-ink">{productTitle(p)}</span>
                              <span className={`block text-xs ${over ? "font-semibold text-amber-700" : "text-slate-500"}`}>
                                {over ? `Only ${p.on_hand} in stock now` : `${p.on_hand} in stock · ${formatNaira(p.unit_price)}`}
                              </span>
                            </span>
                          </label>
                          {line ? (
                            <>
                              <input type="number" min={1} step={1} className={inputCls} value={line.qty} onChange={(e) => updateLine(p.product_id, { qty: e.target.value })} aria-label={`Quantity of ${p.name}`} placeholder="Qty" />
                              <input type="number" min={0} step="any" className={inputCls} value={line.price} onChange={(e) => updateLine(p.product_id, { price: e.target.value })} aria-label={`Unit price of ${p.name}`} placeholder="Unit price ₦" />
                              <p className="text-right text-sm font-semibold tabular-nums text-ink">{formatNaira((Number(line.qty) || 0) * (Number(line.price) || 0))}</p>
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
          </Card>
        </div>

        <aside className="space-y-4 xl:sticky xl:top-24">
          <Card title="Invoice summary">
            <div className="flex items-baseline justify-between">
              <span className="text-sm font-semibold text-ink">Total</span>
              <span className="font-display text-[1.75rem] font-extrabold tracking-tight tabular-nums text-ink">{formatNaira(total)}</span>
            </div>
            {total > 0 && <p className="mt-1 text-xs italic text-slate-500">{nairaInWords(total)}</p>}
            <div className="mt-6 grid gap-4 sm:grid-cols-2 xl:grid-cols-1">
              <Field label="Invoice date"><input type="date" className={inputCls} value={issuedOn} onChange={(e) => setIssuedOn(e.target.value)} /></Field>
              <Field label="Valid until" hint={`Default: ${data.settings.validDays} days from today`}><input type="date" className={inputCls} value={valid} onChange={(e) => setValidUntil(e.target.value)} /></Field>
              <Field label="Delivery" className="sm:col-span-2 xl:col-span-1"><input className={inputCls} value={delivery} onChange={(e) => setDelivery(e.target.value)} placeholder="Pickup at Aba store" /></Field>
              <Field label="Note on the invoice" optional className="sm:col-span-2 xl:col-span-1"><textarea rows={2} className={`${inputCls} h-auto py-2`} value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="e.g. Delivery to Umuahia not included" /></Field>
            </div>
            {short.length > 0 && <div className="mt-4"><Alert tone="warn">More than is in stock now is on this invoice. Check that new goods are coming before the customer pays.</Alert></div>}
            {err && <div className="mt-4"><Alert tone="bad">{err}</Alert></div>}
            <button className={`${btnSun} mt-6 h-11 w-full`} disabled={busy}>{busy && <Loader2 className="size-4 animate-spin" />} Create invoice</button>
            <Link href="/inventory/invoices" className={`${btnGhost} mt-2.5 w-full`}>Cancel</Link>
          </Card>
          <p className="px-1 text-xs leading-relaxed text-slate-500">The invoice gets its own number (e.g. PI-ABA-2612-001) and prints with the bank accounts from Settings.</p>
        </aside>
      </form>
    </>
  );
}
