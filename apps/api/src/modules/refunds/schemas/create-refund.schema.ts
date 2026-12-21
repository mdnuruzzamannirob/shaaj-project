import { z } from "zod";
import { returnLineId } from "../../returns/schemas/create-return.schema.ts";

export const refundReason = z.string().trim().min(1).max(500);
export const createRefundInput = z.strictObject({ returnId: returnLineId, reason: refundReason });
