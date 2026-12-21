import { createHash } from "node:crypto";
import type { z } from "zod";
import type { PrismaClient } from "../../generated/prisma/client.ts";
import { findOrderOperationRetry, lockOrderForTransition, recordOrderOperationRetry } from "../orders/repositories/orders.repository.ts";
import { ProcurementWriteError, writeProcurement } from "../procurement/procurement-write.ts";
import { createReview, findOwnedReview, findOwnedReviewLine, findStaffReview, reviseReview, setReviewModeration } from "./reviews.repository.ts";

import type { moderateReviewInput } from "./schemas/moderate-review.schema.ts";

type ReviewFields = { stars: number; body: string };
type ReviewLine = NonNullable<Awaited<ReturnType<typeof findOwnedReviewLine>>>;

function deliveredForReview(line: ReviewLine, now: Date) {
  const delivered = line.shipmentLines.reduce((sum, part) => sum + part.quantity, 0);
  if (delivered < 1 || delivered > line.quantity) return false;
  if (line.shipmentLines.some(({ shipment }) => shipment.deliveredAt && shipment.deliveredAt <= now)) return true;
  const event = line.order.events[0];
  return line.order.status === "delivered" && line.order._count.shipments === 1 && delivered === line.quantity
    && Boolean(event && event.createdAt <= now);
}

export function writeReview(prisma: PrismaClient, customerId: string, key: string,
  input: ({ lineId: string } | { reviewId: string }) & ReviewFields) {
  return prisma.$transaction(async (tx) => {
    const review = "reviewId" in input ? await findOwnedReview(tx, input.reviewId, customerId) : undefined;
    if ("reviewId" in input && !review) throw new ProcurementWriteError(404);
    const lineId = "lineId" in input ? input.lineId : review!.lineId;
    const reference = await findOwnedReviewLine(tx, lineId, customerId);
    if (!reference || !await lockOrderForTransition(tx, reference.orderId)) throw new ProcurementWriteError(403);
    const line = await findOwnedReviewLine(tx, lineId, customerId);
    if (!line) throw new ProcurementWriteError(403);

    const scope = review ? `review-edit:${customerId}:${review.id}` : `review-create:${customerId}:${lineId}`;
    const requestHash = createHash("sha256").update(JSON.stringify(input)).digest("hex");
    const now = new Date();
    const prior = await findOrderOperationRetry(tx, scope, key);
    if (prior && prior.expiresAt > now) {
      if (prior.requestHash !== requestHash) throw new ProcurementWriteError(409);
      return prior.result;
    }
    if (!deliveredForReview(line, now) || (!review && line.review)) throw new ProcurementWriteError(409);
    const { stars, body } = input;
    const saved = review ? await reviseReview(tx, review.id, { stars, body }) : await createReview(tx, { lineId, customerId, stars, body });
    await recordOrderOperationRetry(tx, { scope, key, requestHash, result: saved, expiresAt: new Date(now.getTime() + 86_400_000) });
    return saved;
  });
}


export function moderateReview(prisma: PrismaClient, actor: { userId: string; sessionId: string }, key: string, id: string,
  input: z.infer<typeof moderateReviewInput>) {
  return writeProcurement(prisma, actor, key, {
    collection: "reviews", operation: "transition", action: `review.${input.action}`, id, data: input,
  }, async (tx) => {
    const reference = await findStaffReview(tx, id);
    if (!reference || !await lockOrderForTransition(tx, reference.line.orderId)) throw new ProcurementWriteError(404);
    const review = await findStaffReview(tx, id);
    if (!review || review.revision !== input.revision ||
      (review.status !== "pending" && !(review.status === "approved" && input.action === "reject"))) throw new ProcurementWriteError(409);
    return setReviewModeration(tx, id, input.action === "approve" ? "approved" : "rejected", input.reason);
  });
}
