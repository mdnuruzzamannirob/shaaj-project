import type { Prisma } from "../../../generated/prisma/client.ts";

type RiskAssessment = {
  id: string; orderId: string; status: string; hits: Prisma.JsonValue; reason: string; createdAt: Date;
  order: { riskStatus: string | null; status: string; riskReviews: {
    id: string; status: string; reason: string; reviewerId: string | null; reviewedAt: Date | null;
  }[] };
};
export function riskReviewResponse(record: RiskAssessment) {
  return { id: record.id, orderId: record.orderId, status: record.order.riskStatus ?? "pending", orderStatus: record.order.status,
    assessmentStatus: record.status, hits: record.hits, reason: record.reason, createdAt: record.createdAt,
    decisions: record.order.riskReviews };
}
