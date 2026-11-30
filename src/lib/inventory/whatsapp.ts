import type { Category, Product, Sale } from "./types";

/*
 * WhatsApp sale notices for Lagos: short and plain, sent as TWO messages, English first, then Chinese.
 *
 *   Divinebase - 2pcs of 15kwh
 *   Divinebase - 20pcs of 550w
 *
 *   From Africell Aba
 *
 * Sent with wa.me links: the app opens WhatsApp with the text ready and the user presses Send.
 */

type Item = Sale["items"][number];

/** "15kwh", "550w", "11kva inverter", "1kwh/500w all-in-one"; falls back to the product name. */
function shortEn(item: Item, p: Product | undefined): string {
  if (!p || p.rating_value == null) return item.product_name;
  const r = Number(p.rating_value);
  switch (p.category) {
    case "battery":
      return `${r}kwh`;
    case "solar_panel":
      return `${r}w`;
    case "inverter":
      return `${r}kva inverter`;
    case "all_in_one":
      return `${r}kwh${p.power_w ? `/${p.power_w}w` : ""} all-in-one`;
    default:
      return item.product_name;
  }
}

const typeZh: Record<Category, string> = {
  battery: "锂电池",
  inverter: "逆变器",
  all_in_one: "逆变储能一体机",
  solar_panel: "太阳能板",
  accessory: "配件",
  other: "商品",
};

/** Chinese counting words: panels 块, inverters and all-in-ones 台, everything else 个. */
const measureZh: Record<Category, string> = {
  battery: "个",
  inverter: "台",
  all_in_one: "台",
  solar_panel: "块",
  accessory: "个",
  other: "个",
};

function shortZh(item: Item, p: Product | undefined): string {
  if (!p) return `${item.qty}个 ${item.product_name}`;
  const r = p.rating_value != null ? Number(p.rating_value) : null;
  const size =
    r == null ? "" : p.category === "all_in_one" ? `${r}kWh${p.power_w ? `/${p.power_w}W` : ""} ` : p.rating_unit ? `${r}${p.rating_unit} ` : "";
  return `${item.qty}${measureZh[p.category]} ${size}${typeZh[p.category]}`;
}

export function saleMessages(sale: Sale, products: Map<string, Product>): { en: string; zh: string } {
  const cancelled = sale.status === "void";
  const en = [
    ...(cancelled ? ["CANCELLED:"] : []),
    ...sale.items.map((i) => `${sale.customer_name} - ${i.qty}${i.qty === 1 ? "pc" : "pcs"} of ${shortEn(i, products.get(i.product_id))}`),
    "",
    "From Africell Aba",
  ].join("\n");
  const zh = [
    ...(cancelled ? ["已取消："] : []),
    ...sale.items.map((i) => `${sale.customer_name} - ${shortZh(i, products.get(i.product_id))}`),
    "",
    "来自 Africell 阿巴分店",
  ].join("\n");
  return { en, zh };
}

/** "+234 812 840 3570" → "2348128403570"; a leading 0 is treated as a Nigerian number. */
export function normalisePhone(raw: string): string {
  let d = raw.replace(/[^\d]/g, "");
  if (d.startsWith("0") && d.length === 11) d = `234${d.slice(1)}`;
  return d;
}

export function whatsappLink(phone: string, text: string): string {
  return `https://wa.me/${normalisePhone(phone)}?text=${encodeURIComponent(text)}`;
}
