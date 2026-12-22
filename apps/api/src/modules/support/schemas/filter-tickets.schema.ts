import { z } from "zod";
import { ticketStatus } from "./update-ticket-status.schema.ts";

export const filterOwnTickets = z.strictObject({
  status: ticketStatus.optional(),
  page: z.coerce.number().int().min(1).max(100_000).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
});

export const filterStaffTickets = filterOwnTickets.extend({
  assigneeId: z.uuid().transform((value) => value.toLowerCase()).optional(),
  q: z.string().trim().min(1).max(160).refine((value) => !value.includes("\0")).optional(),
});
