"use client";

import { useEffect, useState } from "react";
import { FileText, Loader2, Paperclip } from "lucide-react";
import { useInv } from "@/components/inventory/InventoryShell";
import { Alert, Card, btnGhost } from "@/components/inventory/ui";
import { inv } from "@/lib/inventory/client";
import { fetchShipmentFiles } from "@/lib/inventory/queries";
import { formatDateTime } from "@/lib/inventory/format";
import type { ShipmentFile } from "@/lib/inventory/types";

const BUCKET = "inv-receipts";
const MAX_MB = 10;

/**
 * The signed paper waybill(s) for a shipment, shown as photos both Lagos and Aba can open.
 * Files live in the private storage bucket under shipments/<shipment id>/; each view uses a
 * short-lived signed link.
 */
export function WaybillFiles({ shipmentId, names }: { shipmentId: string; names: Map<string, string> }) {
  const { can } = useInv();
  const [files, setFiles] = useState<ShipmentFile[] | null | undefined>(undefined);
  const [urls, setUrls] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  async function load() {
    const list = await fetchShipmentFiles(shipmentId);
    setFiles(list);
    if (!list?.length) return setUrls({});
    const { data } = await inv().storage.from(BUCKET).createSignedUrls(list.map((f) => f.storage_path), 3600);
    setUrls(Object.fromEntries((data ?? []).filter((d) => d.signedUrl).map((d) => [d.path ?? "", d.signedUrl])));
  }

  useEffect(() => {
    void load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [shipmentId]);

  async function add(list: FileList | null) {
    if (!list?.length) return;
    setBusy(true);
    setErr(null);
    for (const f of Array.from(list)) {
      if (f.size > MAX_MB * 1024 * 1024) {
        setErr(`${f.name} is larger than ${MAX_MB} MB.`);
        continue;
      }
      const path = `shipments/${shipmentId}/${Date.now()}-${f.name.replace(/[^\w.\-]+/g, "_")}`;
      const up = await inv().storage.from(BUCKET).upload(path, f, { contentType: f.type });
      if (up.error) {
        setErr(up.error.message);
        continue;
      }
      const ins = await inv().from("inv_shipment_files").insert({ shipment_id: shipmentId, storage_path: path, file_name: f.name, content_type: f.type });
      if (ins.error) setErr(ins.error.message);
    }
    await load();
    setBusy(false);
  }

  // Table not created yet: say so quietly instead of breaking the shipment page.
  if (files === null) {
    return (
      <Card title="Waybill">
        <p className="text-sm text-slate-500">Waybill photos are not switched on yet. An administrator needs to run the shipment-files SQL once.</p>
      </Card>
    );
  }

  return (
    <Card
      title="Waybill"
      subtitle="The signed paper waybill from Lagos. Both branches can open it."
      action={
        can.attachWaybill && (
          <label className={`${btnGhost} no-print cursor-pointer`}>
            {busy ? <Loader2 className="size-4 animate-spin" /> : <Paperclip className="size-4" />} Attach waybill photo
            <input type="file" multiple accept="image/jpeg,image/png,image/webp,application/pdf" className="sr-only" disabled={busy} onChange={(e) => { void add(e.target.files); e.target.value = ""; }} />
          </label>
        )
      }
    >
      {files === undefined ? (
        <p className="text-sm text-slate-500">Loading…</p>
      ) : files.length === 0 ? (
        <p className="text-sm text-slate-500">No waybill attached yet. Take a clear photo of the signed waybill and attach it here.</p>
      ) : (
        <ul className="grid gap-4 sm:grid-cols-2">
          {files.map((f) => {
            const url = urls[f.storage_path];
            const isImage = (f.content_type ?? "").startsWith("image/");
            return (
              <li key={f.id} className="overflow-hidden rounded-xl border border-slate-200">
                <a href={url} target="_blank" rel="noopener noreferrer" className="block bg-slate-50" title="Open full size">
                  {isImage && url ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={url} alt={f.file_name ?? "Waybill"} className="h-72 w-full object-contain" />
                  ) : (
                    <span className="flex h-40 items-center justify-center gap-2 text-sm font-semibold text-brand"><FileText className="size-5" /> Open PDF</span>
                  )}
                </a>
                <div className="border-t border-slate-100 px-3 py-2 text-xs text-slate-500">
                  <p className="truncate font-semibold text-ink">{f.file_name ?? "Waybill"}</p>
                  <p>Added {formatDateTime(f.created_at)}{f.uploaded_by && names.get(f.uploaded_by) ? ` by ${names.get(f.uploaded_by)}` : ""}</p>
                </div>
              </li>
            );
          })}
        </ul>
      )}
      {err && <div className="mt-4"><Alert tone="bad">{err}</Alert></div>}
      <p className="no-print mt-3 text-xs text-slate-500">Photos or PDFs up to {MAX_MB} MB.</p>
    </Card>
  );
}
