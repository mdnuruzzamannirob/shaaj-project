import { searchablePagination } from "../../../common/schemas/pagination.schema.ts";

export const orderPagination = searchablePagination.omit({ q: true });
