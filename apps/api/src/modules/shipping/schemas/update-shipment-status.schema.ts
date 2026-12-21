import { z } from "zod";
import { inspectReturnToOrigin, startReturnToOrigin } from "./return-to-origin.schema.ts";
const reason = z.string().trim().min(1).max(500);
export const updateShipmentStatusInput = z.discriminatedUnion("action", [
  startReturnToOrigin, inspectReturnToOrigin,
  z.strictObject({ action: z.literal("dispatch"), reason, evidenceReference: z.string().trim().min(1).max(250) }),
  z.strictObject({ action: z.literal("cancel"), reason }),
  z.strictObject({ action: z.literal("reconcile-booking"), reason, tracking: z.string().regex(/^[A-Za-z0-9_-]{1,100}$/) }),
]);
