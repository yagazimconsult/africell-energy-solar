"use client";

import { useMemo, useState } from "react";
import { Loader2, Package, Pencil, Plus, Search } from "lucide-react";
import { useInv } from "@/components/inventory/InventoryShell";
import { Alert, Badge, Card, Empty, ErrorBox, Field, Loading, Modal, PageHeader, Table, btnGhost, btnPrimary, btnSun, inputCls, td, th } from "@/components/inventory/ui";
import { inv } from "@/lib/inventory/client";
import { errorMessage, useQuery } from "@/lib/inventory/hooks";
import { fetchProducts } from "@/lib/inventory/queries";
import { formatNaira, ratingLabel } from "@/lib/inventory/format";
import { brands, buildProductName, categories, categoryLabel, unitForCategory, type Category, type Product } from "@/lib/inventory/types";

interface Form {
  sku: string;
  category: Category;
  brand: string;
  rating_value: string;
  power_w: string;
  unit_price: string;
  reorder_level: string;
  description: string;
  active: boolean;
}

const blank: Form = { sku: "", category: "solar_panel", brand: brands[0], rating_value: "", power_w: "", unit_price: "0", reorder_level: "20", description: "", active: true };

export default function ProductsPage() {
  const { can } = useInv();
  const { data, error, loading, reload } = useQuery(fetchProducts, "products");
  const [q, setQ] = useState("");
  const [cat, setCat] = useState<Category | "all">("all");
  const [editing, setEditing] = useState<Product | "new" | null>(null);

  const rows = useMemo(() => {
    const needle = q.trim().toLowerCase();
    return (data ?? []).filter((p) => (cat === "all" || p.category === cat) && (!needle || [p.name, p.sku, p.brand].some((v) => v?.toLowerCase().includes(needle))));
  }, [data, q, cat]);

  return (
    <>
      <PageHeader
        title="Products"
        subtitle="Africell and Deye panels (W), batteries (kWh) and inverters (kVA), plus accessories. Names are created automatically. Selling prices and reorder levels are set here."
        actions={can.addProducts && <button className={btnSun} onClick={() => setEditing("new")}><Plus className="size-4" /> Add product</button>}
      />
      <Card pad={false}>
        <div className="no-print flex flex-wrap items-center gap-3 border-b border-slate-100 px-4 py-3.5">
          <div className="relative min-w-[220px] flex-1">
            <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-slate-500" />
            <input className={`${inputCls} pl-9`} placeholder="Search name, code or brand" value={q} onChange={(e) => setQ(e.target.value)} />
          </div>
          <select className={`${inputCls} w-auto`} value={cat} onChange={(e) => setCat(e.target.value as Category | "all")}>
            <option value="all">All categories</option>
            {categories.map((c) => <option key={c} value={c}>{categoryLabel[c]}</option>)}
          </select>
        </div>
        {loading && !data ? <Loading /> : error ? <div className="p-5"><ErrorBox message={error} onRetry={reload} /></div> : rows.length === 0 ? (
          <Empty icon={<Package className="size-5" />} title="No products yet">Add your first product, for example a 550W solar panel, a 5kVA inverter or a 5kWh battery.</Empty>
        ) : (
          <Table>
            <thead>
              <tr>
                <th className={th}>Product</th><th className={th}>Category</th><th className={th}>Rating</th>
                <th className={`${th} text-right`}>Price</th><th className={`${th} text-right`}>Reorder at</th><th className={th}>Status</th><th className={th} />
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {rows.map((p) => (
                <tr key={p.id}>
                  <td className={td}><p className="font-semibold">{p.name}</p><p className="text-xs text-slate-500">{p.sku}{p.brand ? ` · ${p.brand}` : ""}</p></td>
                  <td className={td}>{categoryLabel[p.category]}</td>
                  <td className={td}>{ratingLabel(p.rating_value, p.rating_unit) || "—"}</td>
                  <td className={`${td} text-right tabular-nums`}>{formatNaira(p.unit_price)}</td>
                  <td className={`${td} text-right tabular-nums`}>{p.reorder_level}</td>
                  <td className={td}>{p.active ? <Badge tone="ok">Active</Badge> : <Badge>Hidden</Badge>}</td>
                  <td className={`${td} text-right`}>{can.editProducts && <button aria-label={`Edit ${p.name}`} className="grid size-8 place-items-center rounded-lg text-slate-500 hover:bg-slate-50 hover:text-ink" onClick={() => setEditing(p)}><Pencil className="size-4" /></button>}</td>
                </tr>
              ))}
            </tbody>
          </Table>
        )}
      </Card>
      {editing && <ProductModal product={editing === "new" ? null : editing} onClose={() => setEditing(null)} onSaved={() => { setEditing(null); reload(); }} />}
    </>
  );
}

function ProductModal({ product, onClose, onSaved }: { product: Product | null; onClose: () => void; onSaved: () => void }) {
  const [f, setF] = useState<Form>(
    product
      ? {
          sku: product.sku,
          category: product.category,
          brand: brands.includes(product.brand as (typeof brands)[number]) ? (product.brand as string) : brands[0],
          rating_value: unitForCategory[product.category] ? product.rating_value?.toString() ?? "" : "",
          power_w: product.power_w?.toString() ?? "",
          unit_price: String(product.unit_price),
          reorder_level: String(product.reorder_level),
          description: product.description ?? "",
          active: product.active,
        }
      : blank,
  );
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const set = <K extends keyof Form>(k: K, v: Form[K]) => setF((s) => ({ ...s, [k]: v }));

  const unit = unitForCategory[f.category];
  const rating = unit && f.rating_value !== "" ? Number(f.rating_value) : null;
  const sku = f.sku.trim().toUpperCase();
  const isAio = f.category === "all_in_one";
  const power = isAio && f.power_w !== "" ? Math.round(Number(f.power_w)) : null;
  const name = buildProductName(f.brand, f.category, rating, sku, power);

  function changeCategory(c: Category) {
    // Switching to accessories/other clears the rating, because those have no unit.
    setF((s) => ({ ...s, category: c, rating_value: unitForCategory[c] ? s.rating_value : "" }));
  }

  async function save(e: React.FormEvent) {
    e.preventDefault();
    setErr(null);
    if (!sku) return setErr("Enter a product code.");
    if (unit && (rating == null || !(rating > 0))) return setErr(`Enter the rating in ${unit}, for example ${unit === "W" ? "550" : "5"}.`);
    if (isAio && !(power && power > 0)) return setErr("Enter the inverter output in watts, for example 500.");
    const payload = {
      sku,
      name,
      category: f.category,
      brand: f.brand,
      rating_value: rating,
      rating_unit: unit && rating != null ? unit : null,
      power_w: isAio ? power : null,
      unit_price: Number(f.unit_price) || 0,
      reorder_level: Math.max(0, Math.floor(Number(f.reorder_level) || 0)),
      description: f.description.trim() || null,
      active: f.active,
    };
    setBusy(true);
    try {
      const q = product ? inv().from("inv_products").update(payload).eq("id", product.id) : inv().from("inv_products").insert(payload);
      const { error } = await q;
      if (error) throw new Error(error.message.includes("duplicate") ? "Another product already uses that code." : error.message);
      onSaved();
    } catch (e2) {
      setErr(errorMessage(e2));
      setBusy(false);
    }
  }

  return (
    <Modal open onClose={onClose} title={product ? "Edit product" : "Add product"} wide>
      <form onSubmit={save} className="space-y-4">
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Product code (SKU)" hint="Short unique code, e.g. PNL-550"><input className={`${inputCls} uppercase`} required value={f.sku} onChange={(e) => set("sku", e.target.value)} /></Field>
          <Field label="Category"><select className={inputCls} value={f.category} onChange={(e) => changeCategory(e.target.value as Category)}>{categories.map((c) => <option key={c} value={c}>{categoryLabel[c]}</option>)}</select></Field>
        </div>
        <div className="grid gap-4 sm:grid-cols-3">
          <Field label="Brand"><select className={inputCls} value={f.brand} onChange={(e) => set("brand", e.target.value)}>{brands.map((b) => <option key={b} value={b}>{b}</option>)}</select></Field>
          <Field label="Rating">
            <input
              className={inputCls}
              type="number"
              step="any"
              min={0}
              required={Boolean(unit)}
              disabled={!unit}
              value={f.rating_value}
              onChange={(e) => set("rating_value", e.target.value)}
              placeholder={unit ? (unit === "W" ? "e.g. 550" : isAio ? "e.g. 1" : "e.g. 5") : "Not needed"}
            />
          </Field>
          <Field label="Unit" hint="Set automatically by the category">
            <div className={`${inputCls} flex items-center bg-slate-50 font-semibold ${unit ? "text-ink" : "text-slate-500"}`} aria-live="polite">{isAio ? "kWh (battery)" : unit ?? "None"}</div>
          </Field>
        </div>
        {isAio && (
          <Field label="Inverter output (W)" hint="All-in-one units have a battery (kWh) and a built-in inverter (W)">
            <input className={inputCls} type="number" min={1} step={1} required value={f.power_w} onChange={(e) => set("power_w", e.target.value)} placeholder="e.g. 500" />
          </Field>
        )}
        <div className="rounded-xl bg-brand-50 px-4 py-3 text-sm ring-1 ring-sky/20">
          <span className="text-slate-500">Product name: </span>
          <b className="text-ink">{name}</b>
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Selling price (₦ per unit)"><input className={inputCls} type="number" min={0} step="any" value={f.unit_price} onChange={(e) => set("unit_price", e.target.value)} /></Field>
          <Field label="Reorder level" hint="Alert Aba and Lagos when stock falls to this number or below"><input className={inputCls} type="number" min={0} step={1} value={f.reorder_level} onChange={(e) => set("reorder_level", e.target.value)} /></Field>
        </div>
        <Field label="Description (optional)"><textarea rows={2} className={inputCls} value={f.description} onChange={(e) => set("description", e.target.value)} /></Field>
        {product && (
          <label className="flex items-center gap-2.5 text-sm"><input type="checkbox" className="size-4 accent-brand" checked={f.active} onChange={(e) => set("active", e.target.checked)} /> Active (untick to hide it from new shipments and sales)</label>
        )}
        {err && <Alert tone="bad">{err}</Alert>}
        <div className="flex gap-3">
          <button className={btnPrimary} disabled={busy}>{busy && <Loader2 className="size-4 animate-spin" />} Save product</button>
          <button type="button" className={btnGhost} onClick={onClose}>Cancel</button>
        </div>
      </form>
    </Modal>
  );
}
