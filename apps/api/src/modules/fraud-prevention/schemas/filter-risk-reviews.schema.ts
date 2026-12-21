import { z } from "zod";
import { searchablePagination } from "../../../common/schemas/pagination.schema.ts";

export const filterRiskReviews = searchablePagination.omit({ q: true }).extend({
  status: z.enum(["pending", "flagged", "approved", "rejected", "cleared"]).optional(),
  from: z.iso.datetime({ offset: true }).optional(), to: z.iso.datetime({ offset: true }).optional(),
}).refine(({ from, to }) => !from || !to || new Date(from) <= new Date(to));
