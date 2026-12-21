import { z } from "zod";
import { searchablePagination } from "../../../common/schemas/pagination.schema.ts";
import { reviewId } from "./create-review.schema.ts";

export const publicReviewQuery = searchablePagination.omit({ q: true }).extend({ productId: reviewId });
export const staffReviewQuery = searchablePagination.extend({ status: z.enum(["pending", "approved", "rejected"]).optional() });
export const moderateReviewInput = z.strictObject({
  action: z.enum(["approve", "reject"]),
  revision: z.int().min(1).max(2_147_483_647),
  reason: z.string().trim().min(1).max(500),
});
