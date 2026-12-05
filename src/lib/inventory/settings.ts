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

/** What is printed on every invoice: branch contact details and the accounts customers pay into. */
export interface BankAccount {
  bank: string;
  number: string;
  name: string;
}

export interface InvoiceSettings {
  address: string;
  phone: string;
  email: string;
  validDays: number;
  banks: BankAccount[];
}

export const DEFAULT_INVOICE_SETTINGS: InvoiceSettings = {
  address: "No. 13 Factory Road, Aba, Abia State, Nigeria",
  phone: "+234 707 518 4478",
  email: "africellaba@gmail.com",
  validDays: 7,
  banks: [
    { bank: "UBA", number: "1024750029", name: "Uchechi Kalunta Uche" },
    { bank: "Opay", number: "9130229219", name: "Uchechi Kalunta Uche" },
  ],
};

const BANK_SLOTS = [1, 2] as const;

export async function fetchInvoiceSettings(): Promise<InvoiceSettings> {
  try {
    const { data, error } = await inv().from("inv_settings").select("key, value").like("key", "invoice_%");
    if (error || !data || data.length === 0) return DEFAULT_INVOICE_SETTINGS;
    const rows = data as { key: string; value: string | null }[];
    const get = (k: string) => rows.find((r) => r.key === k)?.value?.trim() ?? "";
    const d = DEFAULT_INVOICE_SETTINGS;
    return {
      address: get("invoice_address") || d.address,
      phone: get("invoice_phone") || d.phone,
      email: get("invoice_email"),
      validDays: Number(get("invoice_valid_days")) || d.validDays,
      banks: BANK_SLOTS.map((n) => ({ bank: get(`invoice_bank_${n}_bank`), number: get(`invoice_bank_${n}_number`), name: get(`invoice_bank_${n}_name`) })),
    };
  } catch {
    return DEFAULT_INVOICE_SETTINGS;
  }
}

export async function saveInvoiceSettings(s: InvoiceSettings): Promise<void> {
  const rows = [
    { key: "invoice_address", value: s.address.trim() },
    { key: "invoice_phone", value: s.phone.trim() },
    { key: "invoice_email", value: s.email.trim() },
    { key: "invoice_valid_days", value: String(s.validDays) },
    ...BANK_SLOTS.flatMap((n, i) => [
      { key: `invoice_bank_${n}_bank`, value: (s.banks[i]?.bank ?? "").trim() },
      { key: `invoice_bank_${n}_number`, value: (s.banks[i]?.number ?? "").replace(/\s+/g, "") },
      { key: `invoice_bank_${n}_name`, value: (s.banks[i]?.name ?? "").trim() },
    ]),
  ];
  const { error } = await inv().from("inv_settings").upsert(rows);
  if (error) throw new Error(/relation|does not exist|schema cache/i.test(error.message) ? "The settings table has not been created yet. Run the settings SQL in Supabase first." : error.message);
}
