import { randomUUID } from "node:crypto";
import type { z } from "zod";
import type { PrismaClient } from "../../../generated/prisma/client.ts";
import { ProcurementWriteError, writeProcurement } from "../../procurement/procurement-write.ts";
import type { recordSupplierPaymentInput } from "../schemas/record-supplier-payment.schema.ts";
import { jsonPaisa } from "./supplier-payables.service.ts";

export async function recordSupplierPayment(
  prisma: PrismaClient,
  actor: { userId: string; sessionId: string },
  key: string,
  data: z.infer<typeof recordSupplierPaymentInput>,
) {
  return writeProcurement(prisma, actor, key, {
    collection: "supplier-payables", operation: "pay", action: "supplier-payment.record",
    targetCollection: "supplier-entries", id: data.supplierId, data,
  }, async (transaction) => {
    const { supplierId, reference, evidenceReference } = data;
    const amount = BigInt(data.amount);
    const allocations = data.allocations.map(({ receiptEntryId, amount: value }) => ({
      receiptEntryId, amount: BigInt(value),
    }));
    if (allocations.reduce((sum, allocation) => sum + allocation.amount, 0n) !== amount
      || new Date(data.occurredAt).getTime() > Date.now()) throw new ProcurementWriteError(400);

    const [supplier] = await transaction.$queryRaw<{ id: string }[]>`
      SELECT id FROM suppliers WHERE id = ${supplierId}::uuid FOR UPDATE
    `;
    if (!supplier) throw new ProcurementWriteError(404);

    const receiptEntryIds = allocations.map(({ receiptEntryId }) => receiptEntryId);
    const remaining = await transaction.$queryRaw<{ id: string; remaining: string }[]>`
      SELECT e.id,
        (e.amount
         - COALESCE((SELECT sum(a.amount) FROM supplier_payment_allocations AS a WHERE a.receipt_entry_id = e.id), 0)
         - COALESCE((SELECT sum(c.amount) FROM supplier_entries AS c
                     WHERE c.kind = 'credit' AND c.supplier_id = e.supplier_id AND c.receipt_id = e.receipt_id), 0)
        )::text AS remaining
      FROM supplier_entries AS e
      WHERE e.supplier_id = ${supplierId}::uuid AND e.kind = 'receipt' AND e.id = ANY(${receiptEntryIds}::uuid[])
    `;
    const byId = new Map(remaining.map(({ id, remaining: value }) => [id, BigInt(value)]));
    if (allocations.some(({ receiptEntryId, amount: requested }) => requested > (byId.get(receiptEntryId) ?? 0n))) {
      throw new ProcurementWriteError(409);
    }

    const payment = await transaction.supplierEntry.create({
      data: {
        supplierId, actorId: actor.userId, reference, evidenceRef: evidenceReference,
        kind: "payment", amount, occurredAt: new Date(data.occurredAt), eventKey: `supplier-payment:${randomUUID()}`,
        paymentAllocations: { create: allocations },
      },
      select: { id: true },
    });
    const [balance] = await transaction.$queryRaw<{ outstanding: string }[]>`
      SELECT COALESCE(SUM(CASE
        WHEN kind = 'receipt' THEN amount
        WHEN kind IN ('payment', 'credit') THEN -amount
        ELSE 0
      END), 0)::text AS outstanding
      FROM supplier_entries WHERE supplier_id = ${supplierId}::uuid
    `;
    return { id: payment.id, outstanding: jsonPaisa(BigInt(balance.outstanding)) };
  });
}
