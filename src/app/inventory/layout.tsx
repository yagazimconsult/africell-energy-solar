import type { Metadata } from "next";
import { InventoryShell } from "@/components/inventory/InventoryShell";

// Internal staff area: never indexed, never in the sitemap.
export const metadata: Metadata = {
  title: "Inventory",
  robots: { index: false, follow: false, nocache: true },
};

export default function InventoryLayout({ children }: { children: React.ReactNode }) {
  return <InventoryShell>{children}</InventoryShell>;
}
