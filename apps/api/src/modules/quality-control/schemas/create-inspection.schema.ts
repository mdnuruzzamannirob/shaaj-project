import { z } from "zod";

export const inspectionId = z.uuid().transform((id) => id.toLowerCase());
export const inspectionCount = z.int().min(0).max(2_147_483_647);
export const inspectionReason = z.string().trim().min(1).max(500);

export const createInspectionInput = z.strictObject({
  lotId: inspectionId,
  quantity: inspectionCount.min(1),
});
