import { z } from "zod";

const evidence = {
  reason: z.string().trim().min(1).max(500),
  evidenceReference: z.string().trim().min(1).max(250),
};
export const startReturnToOrigin = z.strictObject({ action: z.literal("start-rto"), ...evidence });
export const inspectReturnToOrigin = z.strictObject({
  action: z.literal("inspect-rto"),
  ...evidence,
  issues: z.array(z.strictObject({
    costIssueId: z.uuid().transform((value) => value.toLowerCase()),
    sellable: z.int().min(0).max(2_147_483_647),
    damaged: z.int().min(0).max(2_147_483_647),
  })).min(1).max(1000)
    .refine((issues) => new Set(issues.map(({ costIssueId }) => costIssueId)).size === issues.length)
    .transform((issues) => issues.sort((a, b) => a.costIssueId.localeCompare(b.costIssueId))),
});
