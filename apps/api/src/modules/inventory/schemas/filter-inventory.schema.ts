import { z } from "zod";
import { searchablePagination } from "../../../common/schemas/pagination.schema.ts";

const idInput = z.uuid().transform((id) => id.toLowerCase());
export const stockQuery = searchablePagination.extend({ warehouseId: idInput.optional(), variantId: idInput.optional() });

export const damageQuery = stockQuery.omit({ q: true });
