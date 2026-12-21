import { z } from "zod";
const reason = z.string().trim().min(1).max(500);
export const updateShipmentStatusInput = z.discriminatedUnion("action", [
  z.strictObject({ action: z.literal("dispatch"), reason, evidenceReference: z.string().trim().min(1).max(250) }),
  z.strictObject({ action: z.literal("cancel"), reason }),
]);
