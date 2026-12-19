import { createHash } from "node:crypto";
import type { z } from "zod";
import { Prisma, type PrismaClient } from "../../generated/prisma/client.ts";
import { recordStaffMutation } from "../audit/audit.service.ts";
import type { createSupplierInput } from "./schemas/create-supplier.schema.ts";
import type { updateSupplierInput } from "./schemas/update-supplier.schema.ts";

type SupplierWrite =
  | { operation: "create"; data: z.infer<typeof createSupplierInput> }
  | { operation: "update"; id: string; data: z.infer<typeof updateSupplierInput> };

export class SupplierWriteError extends Error {
  readonly status: 403 | 404 | 409;

  constructor(status: 403 | 404 | 409) {
    super("Supplier write rejected");
    this.status = status;
  }
}

export async function writeSupplier(
  prisma: PrismaClient,
  actor: { userId: string; sessionId: string },
  key: string,
  write: SupplierWrite,
) {
  const { operation, data } = write;
  const scope = `${actor.userId}:suppliers:${write.operation === "update" ? write.id : "create"}`;
  const requestHash = createHash("sha256").update(JSON.stringify(data)).digest("hex");

  try {
    return await prisma.$transaction(async (transaction) => {
      await transaction.$queryRaw`SELECT 1 FROM pg_advisory_xact_lock(hashtextextended(${JSON.stringify([scope, key])}, 0))`;
      const session = await transaction.session.findFirst({
        where: {
          id: actor.sessionId, userId: actor.userId, revokedAt: null, expiresAt: { gt: new Date() },
          user: {
            kind: "STAFF", status: "ACTIVE",
            roles: { some: { role: { permissions: { some: { permission: { code: `suppliers.${operation}` } } } } } },
          },
        },
        select: { id: true },
      });
      if (!session) throw new SupplierWriteError(403);

      const where = { scope_key: { scope, key } };
      const prior = await transaction.idempotency.findUnique({ where });
      if (prior && prior.expiresAt > new Date()) {
        if (prior.requestHash !== requestHash) throw new SupplierWriteError(409);
        return prior.result;
      }
      if (prior) await transaction.idempotency.delete({ where });

      const selection = { id: true };
      const result = write.operation === "update"
        ? await transaction.supplier.update({ where: { id: write.id }, data: write.data, select: selection })
        : await transaction.supplier.create({ data: write.data, select: selection });
      await recordStaffMutation(transaction, actor.userId, `supplier.${operation}`, `suppliers/${result.id}`);
      await transaction.idempotency.create({
        data: { scope, key, requestHash, result, expiresAt: new Date(Date.now() + 24 * 60 * 60 * 1000) },
      });
      return result;
    });
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2025") {
      throw new SupplierWriteError(404);
    }
    throw error;
  }
}
