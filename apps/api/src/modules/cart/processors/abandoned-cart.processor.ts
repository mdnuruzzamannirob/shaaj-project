import type { PrismaClient } from "../../../generated/prisma/client.ts";
import { detectInactiveCarts } from "../services/abandoned-cart.service.ts";

export function processInactiveCarts(prisma: PrismaClient, policy: { inactivitySeconds: number }, at = new Date()) {
  return detectInactiveCarts(prisma, policy.inactivitySeconds, at);
}
