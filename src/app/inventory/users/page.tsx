"use client";

import { useState } from "react";
import { useInv } from "@/components/inventory/InventoryShell";
import { Alert, Badge, Card, ErrorBox, Loading, PageHeader, Table, inputCls, td, th } from "@/components/inventory/ui";
import { inv } from "@/lib/inventory/client";
import { errorMessage, useQuery } from "@/lib/inventory/hooks";
import { fetchProfiles } from "@/lib/inventory/queries";
import { formatDate } from "@/lib/inventory/format";
import { roleLabel, type InvProfile, type InvRole } from "@/lib/inventory/types";

const roles: InvRole[] = ["admin", "aba_staff", "lagos", "pending"];

export default function UsersPage() {
  const { isAdmin, profile } = useInv();
  const { data, error, loading, reload } = useQuery(fetchProfiles, "users");
  const [err, setErr] = useState<string | null>(null);
  const [savingId, setSavingId] = useState<string | null>(null);

  if (!isAdmin) return <Alert tone="warn" title="Administrators only">You do not have access to user management.</Alert>;
  if (loading && !data) return <Loading />;
  if (error || !data) return <ErrorBox message={error ?? "No data"} onRetry={reload} />;

  const admins = data.filter((u) => u.role === "admin" && u.active).length;

  async function update(u: InvProfile, patch: Partial<Pick<InvProfile, "role" | "active">>) {
    setErr(null);
    const nextRole = patch.role ?? u.role;
    const nextActive = patch.active ?? u.active;
    if (u.role === "admin" && u.active && admins <= 1 && (nextRole !== "admin" || !nextActive)) {
      return setErr("There must always be at least one active administrator.");
    }
    setSavingId(u.id);
    try {
      const { error: e } = await inv().from("inv_profiles").update(patch).eq("id", u.id);
      if (e) throw new Error(e.message);
      reload();
    } catch (e2) {
      setErr(errorMessage(e2));
    }
    setSavingId(null);
  }

  return (
    <>
      <PageHeader title="Users & roles" subtitle="Decide who can see and do what. Add new people in the Supabase dashboard (Authentication → Users), then give them a role here." />
      <div className="mb-5 grid gap-3 text-sm sm:grid-cols-3">
        <Card><p className="font-display font-bold">Administrator</p><p className="mt-1 text-slate-500">Everything, including users, cancelling sales and the audit log.</p></Card>
        <Card><p className="font-display font-bold">Aba branch staff</p><p className="mt-1 text-slate-500">Acknowledge shipments, record sales and receipts, manage stock and customers.</p></Card>
        <Card><p className="font-display font-bold">Lagos branch</p><p className="mt-1 text-slate-500">Register shipments and see stock, alerts, acknowledgements, sales and receipts. Cannot change Aba records.</p></Card>
      </div>
      {err && <div className="mb-4"><Alert tone="bad">{err}</Alert></div>}
      <Card pad={false}>
        <Table>
          <thead><tr><th className={th}>Person</th><th className={th}>Joined</th><th className={th}>Role</th><th className={th}>Account</th></tr></thead>
          <tbody className="divide-y divide-slate-100">
            {data.map((u) => (
              <tr key={u.id}>
                <td className={td}><p className="font-semibold">{u.full_name ?? "—"}{u.id === profile.id && <span className="ml-2 text-xs font-normal text-slate-500">(you)</span>}</p><p className="text-xs text-slate-500">{u.email}</p></td>
                <td className={td}>{formatDate(u.created_at)}</td>
                <td className={td}>
                  <select className={`${inputCls} w-auto`} value={u.role} disabled={savingId === u.id} onChange={(e) => update(u, { role: e.target.value as InvRole })} aria-label={`Role for ${u.email}`}>
                    {roles.map((r) => <option key={r} value={r}>{roleLabel[r]}</option>)}
                  </select>
                </td>
                <td className={td}>
                  <button onClick={() => update(u, { active: !u.active })} disabled={savingId === u.id} className="rounded-lg">
                    {u.active ? <Badge tone="ok">Active · click to switch off</Badge> : <Badge tone="bad">Off · click to switch on</Badge>}
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </Table>
      </Card>
    </>
  );
}
