import { z } from "zod";
import { searchablePagination } from "../../../common/schemas/pagination.schema.ts";

export const paymentId = z.uuid().transform((value) => value.toLowerCase());
export const filterPayments = searchablePagination.extend({
  status: z.enum(["initializing", "pending", "paid", "void", "review"]).optional(),
});
export const filterSettlements = searchablePagination.omit({ q: true }).extend({
  from: z.iso.datetime({ offset: true }).optional(),
  to: z.iso.datetime({ offset: true }).optional(),
}).refine(({ from, to }) => !from || !to || new Date(from) <= new Date(to));
