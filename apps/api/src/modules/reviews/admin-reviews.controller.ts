import type { RequestHandler } from "express";
import { accessDenied } from "../../common/middleware/permissions.middleware.ts";
import type { PrismaClient } from "../../generated/prisma/client.ts";
import { orderIdempotencyKey } from "../orders/schemas/cancel-order.schema.ts";
import { ProcurementWriteError } from "../procurement/procurement-write.ts";
import { findStaffReview, listStaffReviews } from "./reviews.repository.ts";
import { moderateReview } from "./reviews.service.ts";
import { reviewId } from "./schemas/create-review.schema.ts";
import { moderateReviewInput, staffReviewQuery } from "./schemas/moderate-review.schema.ts";

const errors = {
  400: { error: { code: "INVALID_INPUT", message: "Check request fields" } },
  403: accessDenied,
  404: { error: { code: "NOT_FOUND", message: "Record unavailable" } },
  409: { error: { code: "CONFLICT", message: "Refresh before retrying" } },
};

function staffResponse({ line, ...review }: NonNullable<Awaited<ReturnType<typeof findStaffReview>>>) {
  return { ...review, productId: line.variant.productId };
}

export function createAdminReviewsController(prisma: PrismaClient) {
  const list: RequestHandler = async (request, response) => {
    const query = staffReviewQuery.safeParse(request.query);
    if (!query.success) { response.status(400).json(errors[400]); return; }
    const result = await listStaffReviews(prisma, query.data);
    response.json({ ...result, items: result.items.map(staffResponse) });
  };

  const detail: RequestHandler = async (request, response) => {
    const id = reviewId.safeParse(request.params.id);
    if (!id.success) { response.status(400).json(errors[400]); return; }
    const result = await findStaffReview(prisma, id.data);
    if (!result) { response.status(404).json(errors[404]); return; }
    response.json(staffResponse(result));
  };

  const transition: RequestHandler = async (request, response) => {
    const id = reviewId.safeParse(request.params.id);
    const key = orderIdempotencyKey.safeParse(request.get("Idempotency-Key"));
    const input = moderateReviewInput.safeParse(request.body);
    if (!id.success || !key.success || !input.success) { response.status(400).json(errors[400]); return; }
    try {
      response.json(await moderateReview(prisma, response.locals.staffActor, key.data, id.data, input.data));
    } catch (error) {
      if (!(error instanceof ProcurementWriteError)) throw error;
      response.status(error.status).json(errors[error.status]);
    }
  };

  return { list, detail, transition };
}
