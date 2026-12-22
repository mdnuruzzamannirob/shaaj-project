import { z } from "zod";
import { dataRequestKind } from "./create-data-request.schema.ts";

export const filterOwnDataRequestsSchema = z.strictObject({
  status: z.enum(["pending", "processing", "completed", "rejected"]).optional(),
  page: z.coerce.number().int().min(1).max(10000).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
});

export const filterDataRequestsSchema = filterOwnDataRequestsSchema.extend({
  kind: dataRequestKind.optional(),
  from: z.iso.datetime().optional(),
  to: z.iso.datetime().optional(),
}).refine(({ from, to }) => !from || !to || new Date(from) <= new Date(to));
