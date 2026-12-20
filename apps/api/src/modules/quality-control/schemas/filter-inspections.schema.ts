import { z } from "zod";
import { searchablePagination } from "../../../common/schemas/pagination.schema.ts";
import { inspectionId } from "./create-inspection.schema.ts";

export const inspectionQuery = searchablePagination.omit({ q: true }).extend({
  warehouseId: inspectionId.optional(),
  status: z.enum(["pending", "completed", "cancelled"]).optional(),
  from: z.iso.date().optional(),
  to: z.iso.date().optional(),
}).refine(({ from, to }) => !from || !to || from <= to);
