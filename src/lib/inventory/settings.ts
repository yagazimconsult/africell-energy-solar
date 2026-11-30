"use client";

import { inv } from "./client";

/** Who receives the WhatsApp sale notices in Lagos. Used until an admin saves a different contact. */
export const DEFAULT_LAGOS_CONTACT = { name: "Mr Mark", phone: "+2348128403570" };

export interface LagosContact {
  name: string;
  phone: string;
}

/**
 * Reads the Lagos WhatsApp contact from the inv_settings table. Falls back to the default when the
 * table does not exist yet or nothing has been saved, so the button always works.
 */
export async function fetchLagosContact(): Promise<LagosContact> {
  try {
    const { data, error } = await inv().from("inv_settings").select("key, value").in("key", ["lagos_whatsapp_name", "lagos_whatsapp_phone"]);
    if (error || !data) return DEFAULT_LAGOS_CONTACT;
    const get = (k: string) => (data as { key: string; value: string | null }[]).find((r) => r.key === k)?.value?.trim();
    return { name: get("lagos_whatsapp_name") || DEFAULT_LAGOS_CONTACT.name, phone: get("lagos_whatsapp_phone") || DEFAULT_LAGOS_CONTACT.phone };
  } catch {
    return DEFAULT_LAGOS_CONTACT;
  }
}

export async function saveLagosContact(c: LagosContact): Promise<void> {
  const { error } = await inv()
    .from("inv_settings")
    .upsert([
      { key: "lagos_whatsapp_name", value: c.name.trim() },
      { key: "lagos_whatsapp_phone", value: c.phone.trim() },
    ]);
  if (error) throw new Error(/relation|does not exist|schema cache/i.test(error.message) ? "The settings table has not been created yet. Run the settings SQL in Supabase first." : error.message);
}
