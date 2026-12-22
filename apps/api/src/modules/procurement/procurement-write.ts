import { createHash } from "node:crypto";
import { Prisma, type PrismaClient } from "../../generated/prisma/client.ts";
import { recordStaffMutation } from "../audit/audit.service.ts";

export class ProcurementWriteError extends Error {
  readonly status: 400 | 403 | 404 | 409;

  constructor(status: 400 | 403 | 404 | 409) {
    super("Procurement write rejected");
    this.status = status;
  }
}

type ProcurementWrite = {
  collection: "suppliers" | "purchases" | "warehouses" | "inventory" | "supplier-payables" | "quality-control" | "purchase-returns" | "returns" | "exchanges" | "refunds" | "reviews" | "zones" | "shipping-methods" | "expense-categories" | "expenses" | "abandoned-carts" | "support-tickets";
  action: Parameters<typeof recordStaffMutation>[2];
  operation: "create" | "update" | "confirm" | "receive" | "adjust" | "transfer" | "invoice" | "pay" | "inspect" | "complete" | "cancel" | "damage" | "transition";
  targetCollection?: "receipts" | "movements" | "supplier-invoices" | "supplier-entries" | "inspections" | "damage-events";
  auditReason?: string;
  permission?: "quality-control.inspect" | "expenses.category" | "expenses.post" | "cart.recovery.send" | "support.assign";
  additionalPermission?: "quality-control.inspect" | "support.status";
  id?: string;
  data: object;
};

export async function writeProcurement(
  prisma: PrismaClient,
  actor: { userId: string; sessionId: string },
  key: string,
  write: ProcurementWrite,
  mutate: (transaction: Prisma.TransactionClient) => Promise<{ id: string }>,
) {
  const { collection, operation, data } = write;
  const scope = operation === "create" || operation === "update"
    ? `${actor.userId}:${collection}:${write.id ?? "create"}`
    : `${actor.userId}:${collection}:${write.id}:${operation}`;
  const requestHash = createHash("sha256").update(JSON.stringify(data)).digest("hex");

  try {
    return await prisma.$transaction(async (transaction) => {
      await transaction.$queryRaw`SELECT 1 FROM pg_advisory_xact_lock(hashtextextended(${JSON.stringify([scope, key])}, 0))`;
      const permissions = [write.permission ?? `${collection}.${operation}`, ...(write.additionalPermission ? [write.additionalPermission] : [])];
      const session = await transaction.session.findFirst({
        where: {
          id: actor.sessionId, userId: actor.userId, revokedAt: null, expiresAt: { gt: new Date() },
          user: {
            kind: "STAFF", status: "ACTIVE",
            AND: permissions.map((code) => ({ roles: { some: { role: { permissions: { some: { permission: { code } } } } } } })),
          },
        },
        select: { id: true },
      });
      if (!session) throw new ProcurementWriteError(403);

      const where = { scope_key: { scope, key } };
      const prior = await transaction.idempotency.findUnique({ where });
      if (prior && prior.expiresAt > new Date()) {
        if (prior.requestHash !== requestHash) throw new ProcurementWriteError(409);
        return prior.result;
      }
      if (prior) await transaction.idempotency.delete({ where });

      const result = await mutate(transaction);
      await recordStaffMutation(transaction, actor.userId, write.action, `${write.targetCollection ?? collection}/${result.id}`, write.auditReason);
      await transaction.idempotency.create({
        data: { scope, key, requestHash, result, expiresAt: new Date(Date.now() + 24 * 60 * 60 * 1000) },
      });
      return result;
    });
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError) {
      if (error.code === "P2025") throw new ProcurementWriteError(404);
      if (error.code === "P2002") throw new ProcurementWriteError(409);
      if (error.code === "P2003") throw new ProcurementWriteError(400);
    }
    throw error;
  }
}
