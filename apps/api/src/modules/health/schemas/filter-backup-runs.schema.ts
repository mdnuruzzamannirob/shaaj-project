import { z } from "zod";
import { searchablePagination } from "../../../common/schemas/pagination.schema.ts";

const dateFilter = z.union([z.iso.date(), z.iso.datetime({ offset: true })]);
export const dateLength = 10;
export const dayMs = 24 * 60 * 60 * 1000;

export const runQuery = searchablePagination.omit({ q: true }).extend({
  kind: z.enum(["backup", "restore_drill"]).optional(),
  status: z.enum(["running", "completed", "verified", "failed"]).optional(),
  from: dateFilter.optional(),
  to: dateFilter.optional(),
});

export function rangeStart(date?: string): Date | undefined {
  if (!date) return;
  return new Date(date.length === dateLength ? `${date}T00:00:00+06:00` : date);
}
