import { z } from "zod";
import { draftInput } from "./create-product.schema.ts";

export const productEditInput = draftInput.extend({
  status: z.enum(["draft", "published", "archived"]).optional(),
});
