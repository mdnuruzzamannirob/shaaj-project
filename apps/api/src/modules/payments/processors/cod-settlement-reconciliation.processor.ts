import type { PrismaClient } from "../../../generated/prisma/client.ts";
import { reconcileNextDueCodStatement } from "../services/cod-reconciliation.service.ts";

const maxBatchesPerPoll = 4;

export async function processDueCodStatements(prisma: PrismaClient, now = new Date()) {
  let processed = 0;
  while (processed < maxBatchesPerPoll && await reconcileNextDueCodStatement(prisma, now)) {
    processed++;
  }
  return processed;
}
