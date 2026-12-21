import { createReturnInput, returnLineId } from "../../returns/schemas/create-return.schema.ts";

export const createExchangeInput = createReturnInput.extend({ variantId: returnLineId });
