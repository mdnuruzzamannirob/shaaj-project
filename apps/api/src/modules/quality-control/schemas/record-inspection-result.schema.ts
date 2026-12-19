import { z } from "zod";
import { inspectionCount, inspectionReason } from "./create-inspection.schema.ts";

export const completeInspectionInput = z.strictObject({
  accepted: inspectionCount,
  rejected: inspectionCount,
  reason: inspectionReason,
});

export const cancelInspectionInput = z.strictObject({ reason: inspectionReason });
