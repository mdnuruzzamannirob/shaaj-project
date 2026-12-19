import type { Prisma } from "../../../generated/prisma/client.ts";
import { lockActiveLots } from "../../inventory/repositories/stock-lot.repository.ts";
import { ProcurementWriteError } from "../../procurement/procurement-write.ts";
import { jsonPaisa } from "../../supplier-payables/services/supplier-payables.service.ts";
import { returnCondition } from "../schemas/create-purchase-return.schema.ts";

export async function completeSupplierHandover(
  transaction: Prisma.TransactionClient,
  actorId: string,
  current: { id: string; supplierId: string; status: string; reference: string },
  evidence: { reason: string; handoverReference: string },
) {
  if (current.status !== "approved") throw new ProcurementWriteError(409);
  const { id, supplierId, reference } = current;
  // Serialize return credits with payments for the same supplier.
  await transaction.$queryRaw`SELECT id FROM suppliers WHERE id = ${supplierId}::uuid FOR UPDATE`;
  const lines = await transaction.purchaseReturnLine.findMany({
    where: { purchaseReturnId: id },
    select: { id: true, lotId: true, condition: true, quantity: true, credit: true },
    orderBy: { id: "asc" },
  });
  if (!lines.length) throw new ProcurementWriteError(409);
  const { lots, stocks } = await lockActiveLots(transaction, lines.map(({ lotId }) => lotId));
  const sellable = new Map<string, number>();
  const credits = new Map<string, bigint>();
  const removals = lines.map((line) => {
    const lot = lots.get(line.lotId);
    const condition = returnCondition.parse(line.condition);
    if (!lot || lot.supplierId !== supplierId || line.quantity > lot[condition]
      || line.credit !== lot.unitCost * BigInt(line.quantity)) throw new ProcurementWriteError(409);
    if (condition === "sellable") sellable.set(lot.stockId, (sellable.get(lot.stockId) ?? 0) + line.quantity);
    credits.set(lot.receiptId, (credits.get(lot.receiptId) ?? 0n) + line.credit);
    return { ...line, condition, lot };
  });
  for (const [stockId, quantity] of sellable) {
    const stock = stocks.get(stockId);
    if (!stock || quantity > stock.reserved || quantity > stock.onHand) throw new ProcurementWriteError(409);
  }

  const ledger = await transaction.supplierEntry.findMany({
    where: { supplierId, receiptId: { in: [...credits.keys()] }, kind: { in: ["receipt", "credit"] } },
    select: { receiptId: true, kind: true, amount: true },
  });
  const liabilities = new Map<string, bigint>();
  const priorCredits = new Map<string, bigint>();
  for (const entry of ledger) {
    if (!entry.receiptId) continue;
    const values = entry.kind === "receipt" ? liabilities : priorCredits;
    values.set(entry.receiptId, (values.get(entry.receiptId) ?? 0n) + entry.amount);
  }
  for (const [receiptId, credit] of credits) {
    const liability = liabilities.get(receiptId);
    if (liability === undefined || credit + (priorCredits.get(receiptId) ?? 0n) > liability) {
      throw new ProcurementWriteError(409);
    }
  }

  const completedAt = new Date();
  for (const { lot, condition, quantity } of removals) {
    const field = { sellable: "sellableQty", quarantine: "quarantineQty", damaged: "damagedQty" }[condition];
    await transaction.stockLot.update({ where: { id: lot.id }, data: { [field]: { decrement: quantity } } });
  }
  for (const [stockId, quantity] of sellable) {
    await transaction.stock.update({
      where: { id: stockId }, data: { onHand: { decrement: quantity }, reserved: { decrement: quantity } },
    });
  }
  await transaction.movement.createMany({
    data: removals.map(({ id: lineId, lot, condition, quantity }) => ({
      stockId: lot.stockId, lotId: lot.id, receiptLineId: lot.receiptLineId, staffId: actorId,
      kind: `supplier_return_${condition}`, delta: -quantity, reason: evidence.reason, reference: id,
      operationKey: `supplier-return:${id}:${lineId}`,
    })),
  });
  await transaction.supplierEntry.createMany({
    data: [...credits].map(([receiptId, amount]) => ({
      supplierId, receiptId, purchaseReturnId: id, actorId, kind: "credit", amount,
      reference: `${reference}:${receiptId}`, eventKey: `supplier-return:${id}:${receiptId}`, occurredAt: completedAt,
    })),
  });
  await transaction.purchaseReturn.update({
    where: { id },
    data: { status: "completed", completedAt, completionReason: evidence.reason, handoverReference: evidence.handoverReference },
  });
  const credit = [...credits.values()].reduce((sum, amount) => sum + amount, 0n);
  return { id, status: "completed", credit: jsonPaisa(credit) };
}
