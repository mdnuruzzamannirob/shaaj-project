import type { PrismaClient } from "../../../generated/prisma/client.ts";
import {
  anonymousVisitRetentionMs, proofGraceMs, retentionBatchSize, retentionCategories, type RetentionCategory, type RetentionPolicy,
} from "../policies/data-retention.policy.ts";
import { cleanRetentionCategory, countRetentionCategory } from "../repositories/data-retention.repository.ts";

export function processDataRetention(prisma: PrismaClient, policy: RetentionPolicy, at = new Date()) {
  const proofCutoff = new Date(at.getTime() - proofGraceMs);
  const visitCutoff = new Date(at.getTime() - anonymousVisitRetentionMs);

  return prisma.$transaction(async (tx) => {
    const [lock] = await tx.$queryRaw<{ acquired: boolean }[]>`
      SELECT pg_try_advisory_xact_lock(102717, 18) AS acquired
    `;
    if (!lock?.acquired) return null;

    const counts: Partial<Record<RetentionCategory, number>> = {};
    for (const category of retentionCategories) {
      if (policy.holds.has(category)) continue;
      counts[category] = policy.mode === "report-only"
        ? await countRetentionCategory(tx, category, proofCutoff, visitCutoff, at)
        : await cleanRetentionCategory(tx, category, proofCutoff, visitCutoff, at, retentionBatchSize);
    }
    return counts;
  });
}
