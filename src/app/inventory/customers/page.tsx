"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { Loader2, Pencil, Plus, Search, Users } from "lucide-react";
import { useInv } from "@/components/inventory/InventoryShell";
import { AgentField, agentNames, normaliseAgent } from "@/components/inventory/AgentField";
import { Alert, Badge, Card, Empty, ErrorBox, Field, Loading, Modal, PageHeader, Table, btnGhost, btnPrimary, btnSun, inputCls, td, th } from "@/components/inventory/ui";
import { inv } from "@/lib/inventory/client";
import { errorMessage, useQuery } from "@/lib/inventory/hooks";
import { fetchCustomers, fetchSales } from "@/lib/inventory/queries";
import { formatDate, formatNaira, formatNumber } from "@/lib/inventory/format";
import type { Customer } from "@/lib/inventory/types";

/** Agent filter: "" = everyone, DIRECT = customers who came on their own, otherwise an agent's name (lower case). */
const DIRECT = "__direct__";

export default function CustomersPage() {
  const { can } = useInv();
  const { data, error, loading, reload } = useQuery(async () => {
    const [customers, sales] = await Promise.all([fetchCustomers(), fetchSales(2000)]);
    return { customers, sales };
  }, "customers");
  const [q, setQ] = useState("");
  const [agentFilter, setAgentFilter] = useState("");
  const [editing, setEditing] = useState<Customer | "new" | null>(null);

  const agents = useMemo(() => agentNames(data?.customers ?? []), [data]);

  const stats = useMemo(() => {
    const m = new Map<string, { n: number; total: number; last: string }>();
    for (const s of data?.sales ?? []) {
      if (!s.customer_id || s.status === "void") continue;
      const cur = m.get(s.customer_id) ?? { n: 0, total: 0, last: s.sold_at };
      cur.n += 1;
      cur.total += Number(s.total);
      if (s.sold_at > cur.last) cur.last = s.sold_at;
      m.set(s.customer_id, cur);
    }
    return m;
  }, [data]);

  // One line per agent: how many customers they brought and what those customers have bought.
  const byAgent = useMemo(() => {
    const m = new Map<string, { agent: string; customers: number; sales: number; total: number }>();
    for (const c of data?.customers ?? []) {
      const a = c.agent?.trim();
      if (!a) continue;
      const key = a.toLowerCase();
      const cur = m.get(key) ?? { agent: agents.find((x) => x.toLowerCase() === key) ?? a, customers: 0, sales: 0, total: 0 };
      const st = stats.get(c.id);
      cur.customers += 1;
      cur.sales += st?.n ?? 0;
      cur.total += st?.total ?? 0;
      m.set(key, cur);
    }
    return [...m.values()].sort((x, y) => y.total - x.total || x.agent.localeCompare(y.agent));
  }, [data, agents, stats]);

  const rows = useMemo(() => {
    const needle = q.trim().toLowerCase();
    return (data?.customers ?? [])
      .filter((c) => {
        const a = c.agent?.trim().toLowerCase() ?? "";
        if (agentFilter === DIRECT) return !a;
        if (agentFilter) return a === agentFilter;
        return true;
      })
      .filter((c) => !needle || [c.name, c.phone, c.email, c.agent].some((v) => v?.toLowerCase().includes(needle)))
      .map((c) => ({ c, st: stats.get(c.id) }));
  }, [data, q, agentFilter, stats]);

  const directCount = (data?.customers ?? []).filter((c) => !c.agent?.trim()).length;

  return (
    <>
      <PageHeader
        title="Customers"
        subtitle="Everyone who has bought from Aba. Customers brought by an agent show the agent's name; the rest came on their own."
        actions={can.manageCustomers && <button className={btnSun} onClick={() => setEditing("new")}><Plus className="size-4" /> Add customer</button>}
      />

      {byAgent.length > 0 && (
        <Card title="Agents" subtitle="Customers each agent brought and what those customers have bought (cancelled sales left out)." pad={false}>
          <Table>
            <thead><tr><th className={th}>Agent</th><th className={`${th} text-right`}>Customers</th><th className={`${th} text-right`}>Sales</th><th className={`${th} text-right`}>Total bought</th></tr></thead>
            <tbody className="divide-y divide-slate-100">
              {byAgent.map((a) => (
                <tr key={a.agent} className="hover:bg-slate-50">
                  <td className={td}><button type="button" className="font-semibold text-brand hover:underline" onClick={() => setAgentFilter(a.agent.toLowerCase())}>{a.agent}</button></td>
                  <td className={`${td} text-right tabular-nums`}>{formatNumber(a.customers)}</td>
                  <td className={`${td} text-right tabular-nums`}>{formatNumber(a.sales)}</td>
                  <td className={`${td} text-right font-semibold tabular-nums`}>{formatNaira(a.total)}</td>
                </tr>
              ))}
            </tbody>
          </Table>
        </Card>
      )}

      <div className={byAgent.length > 0 ? "mt-6" : ""}>
        <Card pad={false}>
          <div className="no-print flex flex-wrap gap-3 border-b border-slate-100 px-4 py-3.5">
            <div className="relative w-full max-w-md">
              <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-slate-500" />
              <input className={`${inputCls} pl-9`} placeholder="Search name, phone, email or agent" value={q} onChange={(e) => setQ(e.target.value)} />
            </div>
            <select className={`${inputCls} w-auto min-w-[220px]`} value={agentFilter} onChange={(e) => setAgentFilter(e.target.value)} aria-label="Filter by agent">
              <option value="">All customers</option>
              <option value={DIRECT}>Came on their own ({directCount})</option>
              {agents.map((a) => <option key={a} value={a.toLowerCase()}>Agent: {a}</option>)}
            </select>
          </div>
          {loading && !data ? <Loading /> : error ? <div className="p-5"><ErrorBox message={error} onRetry={reload} /></div> : rows.length === 0 ? (
            <Empty icon={<Users className="size-5" />} title={data?.customers.length ? "No customers match" : "No customers yet"}>
              {data?.customers.length ? "Try another search or agent." : "Customers are saved when you record a sale and tick “Save this customer”."}
            </Empty>
          ) : (
            <Table>
              <thead><tr><th className={th}>Customer</th><th className={th}>Phone</th><th className={th}>Agent</th><th className={`${th} text-right`}>Purchases</th><th className={`${th} text-right`}>Total spent</th><th className={th}>Last purchase</th>{can.manageCustomers && <th className={th}><span className="sr-only">Edit</span></th>}</tr></thead>
              <tbody className="divide-y divide-slate-100">
                {rows.map(({ c, st }) => (
                  <tr key={c.id}>
                    <td className={td}><Link href={`/inventory/sales?customer=${encodeURIComponent(c.name)}`} className="font-semibold">{c.name}</Link>{c.email && <p className="text-xs text-slate-500">{c.email}</p>}</td>
                    <td className={td}>{c.phone ?? "—"}</td>
                    <td className={td}>{c.agent?.trim() ? <Badge tone="info">{c.agent}</Badge> : <span className="text-slate-400">Direct</span>}</td>
                    <td className={`${td} text-right tabular-nums`}>{st?.n ?? 0}</td>
                    <td className={`${td} text-right font-semibold tabular-nums`}>{formatNaira(st?.total ?? 0)}</td>
                    <td className={td}>{st ? formatDate(st.last) : "—"}</td>
                    {can.manageCustomers && (
                      <td className={`${td} text-right`}><button type="button" className={`${btnGhost} h-8 px-2.5 text-xs`} onClick={() => setEditing(c)}><Pencil className="size-3.5" /> Edit</button></td>
                    )}
                  </tr>
                ))}
              </tbody>
            </Table>
          )}
        </Card>
      </div>
      {editing && <CustomerModal customer={editing === "new" ? null : editing} agents={agents} onClose={() => setEditing(null)} onSaved={() => { setEditing(null); reload(); }} />}
    </>
  );
}

function CustomerModal({ customer, agents, onClose, onSaved }: { customer: Customer | null; agents: string[]; onClose: () => void; onSaved: () => void }) {
  const [f, setF] = useState({
    name: customer?.name ?? "",
    phone: customer?.phone ?? "",
    email: customer?.email ?? "",
    address: customer?.address ?? "",
    agent: customer?.agent ?? "",
  });
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  async function save(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setErr(null);
    try {
      const row = {
        name: f.name.trim(),
        phone: f.phone.trim() || null,
        email: f.email.trim() || null,
        address: f.address.trim() || null,
        agent: normaliseAgent(f.agent, agents) || null,
      };
      const { error } = customer ? await inv().from("inv_customers").update(row).eq("id", customer.id) : await inv().from("inv_customers").insert(row);
      if (error) throw new Error(/agent/i.test(error.message) ? "Agents are not switched on yet. An administrator needs to run the agents SQL in Supabase once." : error.message);
      onSaved();
    } catch (e2) {
      setErr(errorMessage(e2));
      setBusy(false);
    }
  }

  return (
    <Modal open onClose={onClose} title={customer ? `Edit ${customer.name}` : "Add customer"}>
      <form onSubmit={save} className="space-y-4">
        <Field label="Name"><input required className={inputCls} value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} /></Field>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Phone" optional><input type="tel" className={inputCls} value={f.phone} onChange={(e) => setF({ ...f, phone: e.target.value })} /></Field>
          <Field label="Email" optional><input type="email" className={inputCls} value={f.email} onChange={(e) => setF({ ...f, email: e.target.value })} /></Field>
        </div>
        <Field label="Address" optional><input className={inputCls} value={f.address} onChange={(e) => setF({ ...f, address: e.target.value })} /></Field>
        <AgentField value={f.agent} onChange={(agent) => setF({ ...f, agent })} agents={agents} id="customer-agent-names" />
        {err && <Alert tone="bad">{err}</Alert>}
        <div className="flex gap-3"><button className={btnPrimary} disabled={busy}>{busy && <Loader2 className="size-4 animate-spin" />} Save customer</button><button type="button" className={btnGhost} onClick={onClose}>Cancel</button></div>
      </form>
    </Modal>
  );
}
