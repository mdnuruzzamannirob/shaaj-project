import { z } from "zod";

export const searchablePagination = z.strictObject({
  q: z.string().trim().max(100).default(""),
  page: z.string().regex(/^[1-9]\d*$/).transform(Number).pipe(z.int().max(100_000)).optional().default(1),
  limit: z.string().regex(/^[1-9]\d*$/).transform(Number).pipe(z.int().max(100)).optional().default(20),
});
