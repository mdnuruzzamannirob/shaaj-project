import { z } from "zod";
import { createTicketInput } from "./create-ticket.schema.ts";

export const supportTicketId = z.uuid().transform((value) => value.toLowerCase());
export const replyTicketInput = createTicketInput.pick({ body: true });
