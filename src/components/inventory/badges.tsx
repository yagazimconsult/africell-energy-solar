import type { Shipment, StockStatus } from "@/lib/inventory/types";
import { Badge } from "./ui";

export function ShipmentStatusBadge({ s }: { s: Pick<Shipment, "status" | "all_good"> }) {
  if (s.status === "in_transit") return <Badge tone="warn">In transit</Badge>;
  if (s.status === "arrived") return <Badge tone="info">Arrived, awaiting offload</Badge>;
  return s.all_good ? <Badge tone="ok">Received: all good</Badge> : <Badge tone="bad">Received: with damage</Badge>;
}

export function StockBadge({ status }: { status: StockStatus }) {
  if (status === "out") return <Badge tone="bad">Out of stock</Badge>;
  if (status === "low") return <Badge tone="warn">Low stock</Badge>;
  return <Badge tone="ok">In stock</Badge>;
}
