export type InvRole = "admin" | "aba_staff" | "lagos" | "pending";

export const roleLabel: Record<InvRole, string> = {
  admin: "Administrator",
  aba_staff: "Aba branch staff",
  lagos: "Lagos branch",
  pending: "Awaiting approval",
};

export interface InvProfile {
  id: string;
  full_name: string | null;
  email: string | null;
  role: InvRole;
  active: boolean;
  created_at: string;
}

export type Category = "solar_panel" | "battery" | "inverter" | "all_in_one" | "accessory" | "other";
export type RatingUnit = "W" | "kW" | "kVA" | "VA" | "Ah" | "kWh" | "V";

export const categoryLabel: Record<Category, string> = {
  battery: "Batteries",
  inverter: "Inverters",
  all_in_one: "All-in-one (inverter + battery)",
  solar_panel: "Solar panels",
  accessory: "Accessories",
  other: "Other",
};

export const categories = Object.keys(categoryLabel) as Category[];
export const ratingUnits: RatingUnit[] = ["W", "kW", "kVA", "VA", "Ah", "kWh", "V"];

/** The two brands Africell Aba stocks. */
export const brands = ["Africell", "Deye"] as const;
export type Brand = (typeof brands)[number];

/** Each category has one fixed unit: panels in watts, batteries in kWh, inverters in kVA. Accessories have none. */
export const unitForCategory: Record<Category, RatingUnit | null> = {
  solar_panel: "W",
  battery: "kWh",
  inverter: "kVA",
  all_in_one: "kWh",
  accessory: null,
  other: null,
};

const singularLabel: Record<Category, string> = {
  solar_panel: "Solar Panel",
  battery: "Battery",
  inverter: "Inverter",
  all_in_one: "All-in-One",
  accessory: "Accessory",
  other: "Item",
};

/**
 * Product names are built automatically, e.g. "Deye Inverter 5kVA" or "Africell Solar Panel 550W".
 * Items without a rating (accessories) get their product code added so each name stays recognisable.
 */
export function buildProductName(brand: string, category: Category, rating: number | null, sku: string, powerW: number | null = null): string {
  const unit = unitForCategory[category];
  const base = `${brand} ${singularLabel[category]}`.trim();
  // All-in-one units show both the battery (kWh) and the inverter output (W), e.g. "1kWh / 500W".
  if (category === "all_in_one" && rating != null) return `${base} ${Number(rating)}kWh${powerW ? ` / ${powerW}W` : ""}`;
  if (unit && rating != null) return `${base} ${Number(rating)}${unit}`;
  return sku ? `${base} (${sku})` : base;
}

export interface Product {
  id: string;
  sku: string;
  name: string;
  category: Category;
  brand: string | null;
  rating_value: number | null;
  rating_unit: RatingUnit | null;
  /** Inverter output in watts (all-in-one units only). */
  power_w: number | null;
  description: string | null;
  unit_price: number;
  reorder_level: number;
  active: boolean;
}

export type StockStatus = "ok" | "low" | "out";

export interface StockRow {
  product_id: string;
  sku: string;
  name: string;
  category: Category;
  brand: string | null;
  rating_value: number | null;
  rating_unit: RatingUnit | null;
  unit_price: number;
  reorder_level: number;
  active: boolean;
  received_good: number;
  received_damaged: number;
  sold: number;
  adjustments: number;
  incoming: number;
  on_hand: number;
  stock_status: StockStatus;
}

export interface Customer {
  id: string;
  name: string;
  phone: string | null;
  email: string | null;
  address: string | null;
  /** Name of the agent who brought this customer; null when they came on their own. */
  agent: string | null;
  created_at: string;
}

export type ShipmentStatus = "in_transit" | "arrived" | "received";

export interface ShipmentItem {
  id: string;
  shipment_id: string;
  product_id: string;
  qty_sent: number;
  qty_good: number | null;
  qty_damaged: number;
  damage_notes: string | null;
  product: { name: string; sku: string; rating_value: number | null; rating_unit: RatingUnit | null; category: Category } | null;
}

export interface Shipment {
  id: string;
  reference: string;
  status: ShipmentStatus;
  origin: string;
  waybill_no: string | null;
  truck_plate: string | null;
  driver_name: string | null;
  driver_phone: string | null;
  left_lagos_at: string;
  lagos_notes: string | null;
  arrived_at: string | null;
  offload_started_at: string | null;
  offload_completed_at: string | null;
  all_good: boolean | null;
  aba_notes: string | null;
  received_by: string | null;
  received_at: string | null;
  created_by: string | null;
  created_at: string;
  items: ShipmentItem[];
}

export interface SaleItem {
  id: string;
  sale_id: string;
  product_id: string;
  product_name: string;
  qty: number;
  unit_price: number;
  line_total: number;
}

export interface ReceiptFile {
  id: string;
  sale_id: string;
  storage_path: string;
  file_name: string | null;
  content_type: string | null;
  created_at: string;
}

export interface ShipmentFile {
  id: string;
  shipment_id: string;
  storage_path: string;
  file_name: string | null;
  content_type: string | null;
  uploaded_by: string | null;
  created_at: string;
}

export interface Sale {
  id: string;
  receipt_no: string;
  customer_id: string | null;
  customer_name: string;
  customer_phone: string | null;
  sold_at: string;
  payment_method: "cash" | "transfer" | "pos" | "cheque" | "other";
  payment_reference: string | null;
  total: number;
  amount_paid: number;
  vehicle_plate: string | null;
  collector_name: string | null;
  collector_phone: string | null;
  collected_on_foot: boolean;
  goods_condition_ok: boolean;
  goods_notes: string | null;
  status: "completed" | "void";
  void_reason: string | null;
  voided_at: string | null;
  recorded_by: string | null;
  created_at: string;
  items: SaleItem[];
  files: ReceiptFile[];
}

export interface MonthlySales {
  month: string; // YYYY-MM-DD (first of month)
  sales_count: number;
  revenue: number;
}

export interface MonthlyProductSales {
  month: string;
  product_id: string;
  product_name: string;
  category: Category;
  units: number;
  revenue: number;
}

export interface AuditEntry {
  id: number;
  table_name: string;
  row_id: string | null;
  action: string;
  actor: string | null;
  changed_at: string;
  old_data: Record<string, unknown> | null;
  new_data: Record<string, unknown> | null;
}

export interface StockAdjustment {
  id: string;
  product_id: string;
  qty_change: number;
  reason: string;
  created_at: string;
}

export const paymentLabel: Record<Sale["payment_method"], string> = {
  cash: "Cash",
  transfer: "Bank transfer",
  pos: "POS",
  cheque: "Cheque",
  other: "Other",
};

export type InvoiceStatus = "open" | "paid" | "cancelled";

export const invoiceStatusLabel: Record<InvoiceStatus, string> = { open: "Awaiting payment", paid: "Paid", cancelled: "Cancelled" };

export interface InvoiceItem {
  id: string;
  invoice_id: string;
  product_id: string;
  product_name: string;
  qty: number;
  unit_price: number;
  line_total: number;
}

/** A proforma invoice: a price offer sent before payment. It does not touch stock. */
export interface Invoice {
  id: string;
  invoice_no: string;
  customer_id: string | null;
  customer_name: string;
  customer_phone: string | null;
  customer_address: string | null;
  issued_on: string;
  valid_until: string | null;
  notes: string | null;
  /** e.g. "Pickup at Aba store" or "Delivery to Umuahia: ₦20,000". */
  delivery: string | null;
  total: number;
  status: InvoiceStatus;
  sale_id: string | null;
  created_by: string | null;
  created_at: string;
  items: InvoiceItem[];
}
