import type { Prisma } from "../../../generated/prisma/client.ts";

import { approvedReturnClaims } from "../../inventory/repositories/stock-lot.repository.ts";

export async function withQuarantineBalance(
  transaction: Prisma.TransactionClient,
  rows: Prisma.InspectionGetPayload<{ select: typeof selection }>[],
) {
  const lotIds = rows.map(({ lotId }) => lotId);
  const returns = await approvedReturnClaims(transaction, lotIds);
  const pending = await transaction.inspection.groupBy({
    by: ["lotId"], where: { lotId: { in: lotIds }, status: "pending" },
    _sum: { quantity: true },
  });
  const claimed = new Map(pending.map((row) => [row.lotId, row._sum.quantity ?? 0]));
  return rows.map(({ lot, ...row }) => ({
    ...row, ...lot.stock, quarantine: lot.quarantineQty,
    availableToInspect: lot.quarantineQty - (claimed.get(row.lotId) ?? 0) - (returns.get(row.lotId)?.quarantine ?? 0),
  }));
}

export const selection = {
  id: true, lotId: true, inspectorId: true, quantity: true, accepted: true, rejected: true,
  reason: true, status: true, createdAt: true, inspectedAt: true,
  lot: { select: { quarantineQty: true, stock: { select: { warehouseId: true, variantId: true } } } },
} satisfies Prisma.InspectionSelect;

export async function listInspectionRecords(transaction: Prisma.TransactionClient, where: Prisma.InspectionWhereInput, page: number, limit: number) {
  return Promise.all([
    transaction.inspection.count({ where }),
    transaction.inspection.findMany({
      where, select: selection, orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      skip: (page - 1) * limit, take: limit,
    }),
  ]);
}

export async function findInspectionRecord(transaction: Prisma.TransactionClient, id: string) {
  return transaction.inspection.findUnique({ where: { id: id }, select: selection });
}
