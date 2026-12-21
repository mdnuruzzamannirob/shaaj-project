import { z } from "zod";
import type { findOwnedReturnLine } from "../returns.repository.ts";

const day = 86_400_000;
type ReturnLine = NonNullable<Awaited<ReturnType<typeof findOwnedReturnLine>>>;

export function loadReturnPolicy(env: NodeJS.ProcessEnv) {
  const days = env.RETURN_WINDOW_DAYS ? z.coerce.number().int().min(1).max(365).parse(env.RETURN_WINDOW_DAYS) : 0;
  const variants = (env.RETURN_EXCLUDED_VARIANT_IDS?.trim() || undefined)?.split(",").map((value) => z.uuid().parse(value.trim()).toLowerCase()) ?? [];
  return { duration: days * day, excludedVariants: new Set(variants) };
}

export type ReturnPolicy = ReturnType<typeof loadReturnPolicy>;

export function eligibleReturnAllocations(line: ReturnLine, policy: ReturnPolicy, now: Date) {
  if (!policy.duration || policy.excludedVariants.has(line.variantId)) return [];
  const usage = new Map<string, number>();
  let claimed = 0;
  for (const claim of line.returns) {
    claimed += claim.quantity;
    if (claim.allocations.reduce((sum, part) => sum + part.quantity, 0) !== claim.quantity) return [];
    for (const part of claim.allocations) usage.set(part.shipmentId, (usage.get(part.shipmentId) ?? 0) + part.quantity);
  }
  const delivered = line.shipmentLines.reduce((sum, part) => sum + part.quantity, 0);
  if (delivered > line.quantity || claimed > delivered) return [];
  const legacyDate = line.order.status === "delivered" && line.order._count.shipments === 1 && line.shipmentLines.length === 1 && delivered === line.quantity
    ? line.order.events[0]?.createdAt : undefined;
  return line.shipmentLines.flatMap(({ quantity, shipment }) => {
    const date = shipment.deliveredAt ?? legacyDate;
    const available = quantity - (usage.get(shipment.id) ?? 0);
    if (!date || date > now || now.getTime() - date.getTime() >= policy.duration || available <= 0) return [];
    return [{ shipmentId: shipment.id, quantity: available, deliveredAt: date }];
  }).sort((a, b) => a.deliveredAt.getTime() - b.deliveredAt.getTime() || a.shipmentId.localeCompare(b.shipmentId));
}
