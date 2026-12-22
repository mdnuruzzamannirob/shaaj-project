import { z } from "zod";

const date = z.iso.date().refine((value) => !value.startsWith("0000"));

export const filterPostingSources = z.strictObject({
  from: date,
  to: date,
  page: z.coerce.number().int().min(1).max(100_000).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
}).refine(({ from, to }) => from <= to);
