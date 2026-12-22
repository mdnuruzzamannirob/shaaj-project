import { z } from "zod";

export const ticketStatus = z.enum(["open", "in_progress", "resolved", "closed"]);

export const updateTicketInput = z.strictObject({
  assigneeId: z.uuid().transform((value) => value.toLowerCase()).nullable().optional(),
  status: ticketStatus.optional(),
}).refine(({ assigneeId, status }) => assigneeId !== undefined || status !== undefined);
