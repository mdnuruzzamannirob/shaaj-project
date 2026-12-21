import type { RequestHandler } from "express";
import { z } from "zod";
import { accessDenied } from "../../common/middleware/permissions.middleware.ts";
import { searchablePagination } from "../../common/schemas/pagination.schema.ts";
import type { PrismaClient } from "../../generated/prisma/client.ts";
import { orderIdempotencyKey } from "../orders/schemas/cancel-order.schema.ts";
import { ProcurementWriteError } from "../procurement/procurement-write.ts";
import { listOwnReviews, listPublicReviews } from "./reviews.repository.ts";
import { writeReview } from "./reviews.service.ts";
import { createReviewInput, reviewId } from "./schemas/create-review.schema.ts";
import { updateReviewInput } from "./schemas/update-review.schema.ts";

const errors = {
  400: { error: { code: "INVALID_INPUT", message: "Check request fields" } },
  403: accessDenied,
  404: { error: { code: "NOT_FOUND", message: "Record unavailable" } },
  409: { error: { code: "CONFLICT", message: "Review unavailable or retry request changed" } },
};
import { publicReviewQuery } from "./schemas/moderate-review.schema.ts";

const pagination = searchablePagination.omit({ q: true });
const editRequest = z.object({ id: reviewId, body: updateReviewInput })
  .transform(({ id, body }) => ({ ...body, reviewId: id }));

export function createReviewsController(prisma: PrismaClient) {
  const submit = (edit: boolean): RequestHandler => async (request, response) => {
    const key = orderIdempotencyKey.safeParse(request.get("Idempotency-Key"));
    const input = edit ? editRequest.safeParse({ id: request.params.id, body: request.body })
      : createReviewInput.safeParse(request.body);
    if (!key.success || !input.success) { response.status(400).json(errors[400]); return; }
    try {
      response.json(await writeReview(prisma, response.locals.customerId, key.data, input.data));
    } catch (error) {
      if (!(error instanceof ProcurementWriteError)) throw error;
      response.status(error.status).json(errors[error.status]);
    }
  };

  const own: RequestHandler = async (request, response) => {
    const query = pagination.safeParse(request.query);
    if (!query.success) { response.status(400).json(errors[400]); return; }
    response.json(await listOwnReviews(prisma, response.locals.customerId, query.data.page, query.data.limit));
  };

  const browse: RequestHandler = async (request, response) => {
    const query = publicReviewQuery.safeParse(request.query);
    if (!query.success) { response.status(400).json(errors[400]); return; }
    const { productId, page, limit } = query.data;
    response.json(await listPublicReviews(prisma, productId, page, limit));
  };

  return { create: submit(false), edit: submit(true), own, browse };
}
