import { z } from "zod";
import { searchablePagination } from "../../../common/schemas/pagination.schema.ts";
import { codStatementCarrier, codStatementDate } from "./record-cod-settlement.schema.ts";

export const filterCodSettlements = searchablePagination.omit({ q: true }).extend({
  carrier: codStatementCarrier.optional(),
  status: z.enum(["pending", "partial", "reconciled"]).optional(),
  from: codStatementDate.optional(),
  to: codStatementDate.optional(),
}).refine(({ from, to }) => !from || !to || from <= to);

export type CodStatementFilter = z.infer<typeof filterCodSettlements>;
