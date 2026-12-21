import { z } from "zod";
import { searchablePagination } from "../../../common/schemas/pagination.schema.ts";

export const filterRiskRules = searchablePagination.extend({
  active: z.enum(["true", "false"]).transform((value) => value === "true").optional(),
});
