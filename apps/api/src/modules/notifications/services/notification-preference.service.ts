import { createHash } from "node:crypto";
import type { z } from "zod";
import type { Prisma, PrismaClient } from "../../../generated/prisma/client.ts";
import { findOrderOperationRetry, recordOrderOperationRetry } from "../../orders/repositories/orders.repository.ts";
import { ProcurementWriteError } from "../../procurement/procurement-write.ts";
import { lockNotificationPreferences, readNotificationPreferences, saveNotificationPreferences } from "../notifications.repository.ts";
import { storedNotificationPreferences, type updateNotificationPreferences } from "../schemas/update-preferences.schema.ts";

function preferencesObject(value: Prisma.JsonValue): Prisma.JsonObject {
  return value && typeof value === "object" && !Array.isArray(value) ? value : {};
}

export function notificationPreferences(value: Prisma.JsonValue) {
  return storedNotificationPreferences.parse(preferencesObject(value));
}

export async function readPreferences(prisma: PrismaClient, customerId: string) {
  const customer = await readNotificationPreferences(prisma, customerId);
  if (!customer) throw new ProcurementWriteError(403);
  return notificationPreferences(customer.preferences);
}

export function updatePreferences(prisma: PrismaClient, customerId: string, key: string, input: z.infer<typeof updateNotificationPreferences>) {
  return prisma.$transaction(async (tx) => {
    const customer = await lockNotificationPreferences(tx, customerId);
    if (!customer) throw new ProcurementWriteError(403);
    const scope = `notification-preferences:${customerId}`;
    const requestHash = createHash("sha256").update(JSON.stringify(input)).digest("hex");
    const now = new Date();
    const prior = await findOrderOperationRetry(tx, scope, key);
    if (prior && prior.expiresAt > now) {
      if (prior.requestHash !== requestHash) throw new ProcurementWriteError(409);
      return prior.result;
    }
    await saveNotificationPreferences(tx, customerId, { ...preferencesObject(customer.preferences), ...input });
    const result = { message: "Request accepted" };
    await recordOrderOperationRetry(tx, { scope, key, requestHash, result, expiresAt: new Date(now.getTime() + 86_400_000) });
    return result;
  });
}
