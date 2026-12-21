import { z } from "zod";
import { updateReviewInput } from "./update-review.schema.ts";

export const reviewId = z.uuid().transform((value) => value.toLowerCase());
export const createReviewInput = updateReviewInput.extend({ lineId: reviewId });
