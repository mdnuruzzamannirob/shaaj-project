import { z } from "zod";

export const updateReviewInput = z.strictObject({
  stars: z.int().min(1).max(5),
  body: z.string().trim().min(1).max(2000),
});
