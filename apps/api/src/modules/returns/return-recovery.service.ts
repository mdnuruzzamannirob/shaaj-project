import type { Prisma } from "../../generated/prisma/client.ts";
import { postRecoveredCosts } from "../finance/services/cogs.service.ts";
import { lockActiveStock } from "../inventory/repositories/inventory.repository.ts";
import { lockReservationWarehouses } from "../inventory/repositories/stock-reservation.repository.ts";
import { ProcurementWriteError } from "../procurement/procurement-write.ts";
import { ensureRecoveryStock, markReturnInventoryRecovered, readReturnRecovery, restoreInspectedCostLink } from "./returns.repository.ts";

export async function recoverInspectedStock(tx: Prisma.TransactionClient, id: string, staffId: string, reason: string) {
  const claim = await readReturnRecovery(tx, id);
  if (!["inspected", "completed"].includes(claim.status) || claim.costLinkStatus !== "linked" || claim.inventoryRecoveredAt ||
      !claim.inspectedAt || !claim.inspectionWarehouseId || !claim.receivedQuantity) throw new ProcurementWriteError(409);
  const counts = claim.costLinks.reduce((sum, link) => ({
    sellable: sum.sellable + link.sellable, damaged: sum.damaged + link.damaged,
  }), { sellable: 0, damaged: 0 });
  if (counts.sellable !== claim.sellable || counts.damaged !== claim.damaged ||
      counts.sellable + counts.damaged !== claim.receivedQuantity ||
      !(await lockReservationWarehouses(tx, [claim.inspectionWarehouseId])).length) throw new ProcurementWriteError(409);
  const stock = await ensureRecoveryStock(tx, claim.inspectionWarehouseId, claim.line.variantId);
  await lockActiveStock(tx, [stock.id]);
  for (const { sellable, damaged, costIssue } of claim.costLinks) {
    const quantity = sellable + damaged;
    if (quantity > costIssue.quantity || costIssue.lot.unitCost !== costIssue.unitCost) throw new ProcurementWriteError(409);
    if (!await restoreInspectedCostLink(tx, {
      returnId: id, costIssueId: costIssue.id, stockId: stock.id, receiptLineId: costIssue.lot.receiptLineId,
      orderLineId: claim.line.id, unitCost: costIssue.unitCost, receivedAt: costIssue.lot.receivedAt, sellable, damaged, staffId, reason,
    })) throw new ProcurementWriteError(409);
    await postRecoveredCosts(tx, {
      returnId: id, issueId: costIssue.id, quantity, unitCost: costIssue.unitCost, recognizedAt: claim.inspectedAt,
    });
  }
  return markReturnInventoryRecovered(tx, id);
}
