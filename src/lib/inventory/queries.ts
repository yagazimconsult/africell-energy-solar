"use client";

import { inv, ok } from "./client";
import type { Customer, InvProfile, Invoice, MonthlyProductSales, MonthlySales, Product, Sale, Shipment, ShipmentFile, StockRow } from "./types";

const SHIPMENT_SELECT = "*, items:inv_shipment_items(*, product:inv_products(name, sku, rating_value, rating_unit, category))";
const INVOICE_SELECT = "*, items:inv_invoice_items(*)";
const SALE_SELECT = "*, items:inv_sale_items(*), files:inv_receipt_files(*)";

// Products are always listed in the same order: batteries, then inverters, then solar panels, then
// accessories, each from the smallest rating up (e.g. 5kWh → 25kWh, 1.5kVA → 11kVA, 550W → 650W).
const CATEGORY_ORDER: Record<string, number> = { battery: 0, inverter: 1, all_in_one: 2, solar_panel: 3, accessory: 4, other: 5 };

export function byCatalogueOrder<T extends { category: string; rating_value: number | null; name: string }>(a: T, b: T): number {
  return (
    (CATEGORY_ORDER[a.category] ?? 9) - (CATEGORY_ORDER[b.category] ?? 9) ||
    (Number(a.rating_value ?? Infinity) - Number(b.rating_value ?? Infinity)) ||
    a.name.localeCompare(b.name)
  );
}

export async function fetchStock(): Promise<StockRow[]> {
  const rows: StockRow[] = ok(await inv().from("inv_stock").select("*"));
  return rows.sort(byCatalogueOrder);
}

export async function fetchProducts(): Promise<Product[]> {
  const rows: Product[] = ok(await inv().from("inv_products").select("*"));
  return rows.sort(byCatalogueOrder);
}

export async function fetchShipments(): Promise<Shipment[]> {
  return ok(await inv().from("inv_shipments").select(SHIPMENT_SELECT).order("left_lagos_at", { ascending: false }));
}

/**
 * Waybill photos attached to a shipment. Returns null (instead of failing the whole page) if the
 * shipment-files table has not been created yet, so the page still works before that SQL is run.
 */
export async function fetchShipmentFiles(shipmentId: string): Promise<ShipmentFile[] | null> {
  const { data, error } = await inv().from("inv_shipment_files").select("*").eq("shipment_id", shipmentId).order("created_at");
  if (error) return null;
  return data as ShipmentFile[];
}

export async function fetchShipment(id: string): Promise<Shipment | null> {
  return ok(await inv().from("inv_shipments").select(SHIPMENT_SELECT).eq("id", id).maybeSingle());
}

export async function fetchSales(limit = 500): Promise<Sale[]> {
  return ok(await inv().from("inv_sales").select(SALE_SELECT).order("sold_at", { ascending: false }).limit(limit));
}

export async function fetchSale(id: string): Promise<Sale | null> {
  return ok(await inv().from("inv_sales").select(SALE_SELECT).eq("id", id).maybeSingle());
}

/** Null when the invoices table has not been created yet, so the page can say so instead of failing. */
export async function fetchInvoices(): Promise<Invoice[] | null> {
  const { data, error } = await inv().from("inv_invoices").select(INVOICE_SELECT).order("created_at", { ascending: false }).limit(500);
  if (error) return null;
  return data as Invoice[];
}

export async function fetchInvoice(id: string): Promise<Invoice | null> {
  return ok(await inv().from("inv_invoices").select(INVOICE_SELECT).eq("id", id).maybeSingle());
}

export async function fetchCustomers(): Promise<Customer[]> {
  return ok(await inv().from("inv_customers").select("*").order("name"));
}

export async function fetchProfiles(): Promise<InvProfile[]> {
  return ok(await inv().from("inv_profiles").select("*").order("created_at"));
}

export async function fetchMonthlySales(): Promise<MonthlySales[]> {
  return ok(await inv().from("inv_monthly_sales").select("*").order("month"));
}

export async function fetchMonthlyProductSales(): Promise<MonthlyProductSales[]> {
  return ok(await inv().from("inv_monthly_product_sales").select("*").order("month"));
}

/** id → display name, for "received by" style labels. */
export function nameMap(profiles: InvProfile[]): Map<string, string> {
  return new Map(profiles.map((p) => [p.id, p.full_name ?? p.email ?? "Unknown"]));
}
