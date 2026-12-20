import { z } from "zod";
import { searchablePagination } from "../../../common/schemas/pagination.schema.ts";

export const orderPagination = searchablePagination.omit({ q: true });
export const orderIdSchema = z.uuid().transform((value) => value.toLowerCase());
