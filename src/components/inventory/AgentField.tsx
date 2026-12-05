"use client";

import { Field, inputCls } from "@/components/inventory/ui";
import type { Customer } from "@/lib/inventory/types";

/** Agent names already used, each spelled the way it was first saved, A–Z. */
export function agentNames(customers: Pick<Customer, "agent">[]): string[] {
  const seen = new Map<string, string>();
  for (const c of customers) {
    const a = c.agent?.trim();
    if (a && !seen.has(a.toLowerCase())) seen.set(a.toLowerCase(), a);
  }
  return [...seen.values()].sort((x, y) => x.localeCompare(y));
}

/** Make a typed agent match an existing agent's spelling ("emeka" → "Emeka"), or keep it as typed. */
export function normaliseAgent(value: string, known: string[]): string {
  const v = value.trim().replace(/\s+/g, " ");
  return known.find((k) => k.toLowerCase() === v.toLowerCase()) ?? v;
}

/**
 * Optional "Brought by agent" box. Suggests agents already used, but any new name can be typed.
 * Leave it empty when the customer came on their own.
 */
export function AgentField({ value, onChange, agents, className = "", id = "agent-names" }: { value: string; onChange: (v: string) => void; agents: string[]; className?: string; id?: string }) {
  return (
    <Field label="Brought by agent" optional hint="Leave empty if the customer came on their own. Type a new name or pick one already used." className={className}>
      <input className={inputCls} list={id} value={value} onChange={(e) => onChange(e.target.value)} placeholder="Agent's name" autoComplete="off" />
      <datalist id={id}>{agents.map((a) => <option key={a} value={a} />)}</datalist>
    </Field>
  );
}
