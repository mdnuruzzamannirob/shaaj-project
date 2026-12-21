import { z } from "zod";
import { dispatchExchangeInput } from "./complete-exchange.schema.ts";
import { returnLineId } from "../../returns/schemas/create-return.schema.ts";

const reason = z.string().trim().min(1).max(500);
export const replacementActionInput = z.discriminatedUnion("action", [
  dispatchExchangeInput,
  z.strictObject({ action: z.literal("reserve"), reason, warehouseId: returnLineId }),
  z.strictObject({ action: z.literal("reject"), reason }),
]);
