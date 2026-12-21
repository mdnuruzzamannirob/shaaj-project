import type { Prisma } from "../../generated/prisma/client.ts";
import { ProcurementWriteError } from "../procurement/procurement-write.ts";
import { readOriginalIssueCapacity, readReturnCostSources, readUnlinkedReturnAllocations, saveReturnCostLinks } from "./returns.repository.ts";

export async function linkInspectedReturnCosts(tx: Prisma.TransactionClient, id: string, sellable: number, damaged: number) {
  const { lineId, allocations } = await readReturnCostSources(tx, id);
  if (!allocations.length) return "unavailable";
  if (allocations.some(({ shipment }) => shipment.status !== "delivered")) throw new ProcurementWriteError(409);

  const shipmentIds = allocations.map(({ shipmentId }) => shipmentId);
  const issues = await readOriginalIssueCapacity(tx, lineId, shipmentIds);
  const historic = await readUnlinkedReturnAllocations(tx, id, lineId, shipmentIds);
  const historicByShipment = new Map<string, number>();
  for (const { shipmentId, quantity } of historic) {
    historicByShipment.set(shipmentId, (historicByShipment.get(shipmentId) ?? 0) + quantity);
  }
  const byDeliveryTime = allocations.sort((a, b) =>
    (a.shipment.deliveredAt?.getTime() ?? 0) - (b.shipment.deliveredAt?.getTime() ?? 0) || a.shipmentId.localeCompare(b.shipmentId));

  let remaining = sellable + damaged;
  let remainingSellable = sellable;
  const links: { costIssueId: string; sellable: number; damaged: number }[] = [];
  for (const allocation of byDeliveryTime) {
    if (!remaining) break;
    let needed = Math.min(remaining, allocation.quantity);
    const source = issues.filter((issue) => issue.shipmentId === allocation.shipmentId);
    if (!source.length) return "unavailable";
    let unlinked = historicByShipment.get(allocation.shipmentId) ?? 0;
    for (const issue of source) {
      const linked = issue.returnLinks.reduce((total, link) => total + link.sellable + link.damaged, 0);
      const capacity = issue.quantity - linked;
      if (capacity < 0) throw new ProcurementWriteError(409);
      const reserved = Math.min(unlinked, capacity);
      unlinked -= reserved;
      const quantity = Math.min(needed, capacity - reserved);
      if (!quantity) continue;
      const available = Math.min(remainingSellable, quantity);
      links.push({ costIssueId: issue.id, sellable: available, damaged: quantity - available });
      remainingSellable -= available;
      remaining -= quantity;
      needed -= quantity;
      if (!needed) break;
    }
    if (needed) throw new ProcurementWriteError(409);
  }
  if (remaining) throw new ProcurementWriteError(409);
  await saveReturnCostLinks(tx, id, links);
  return "linked";
}
