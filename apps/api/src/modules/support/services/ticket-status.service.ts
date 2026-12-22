import { randomUUID } from "node:crypto";
import type { z } from "zod";
import type { PrismaClient } from "../../../generated/prisma/client.ts";
import { recordStaffMutation } from "../../audit/audit.service.ts";
import { queueSupportInboxNotice } from "../../notifications/listeners/ticket-replied.listener.ts";
import { ProcurementWriteError, writeProcurement } from "../../procurement/procurement-write.ts";
import { findSupportAssignee, lockSupportTicket, readTicketLifecycle, updateTicketLifecycle } from "../repositories/support-tickets.repository.ts";
import type { updateTicketInput } from "../schemas/update-ticket-status.schema.ts";

const transitions: Readonly<Record<string, readonly string[]>> = {
  open: ["in_progress", "resolved"],
  in_progress: ["open", "resolved"],
  resolved: ["in_progress", "closed"],
  closed: ["open"],
};

const statusNotice = {
  open: "SHAAJ support reopened your ticket.",
  in_progress: "SHAAJ support is working on your ticket.",
  resolved: "SHAAJ support resolved your ticket.",
  closed: "SHAAJ support closed your ticket.",
};

export function changeTicketLifecycle(prisma: PrismaClient, actor: { userId: string; sessionId: string },
  id: string, key: string, input: z.infer<typeof updateTicketInput>) {
  const { assigneeId, status } = input;
  return writeProcurement(prisma, actor, key, {
    collection: "support-tickets", operation: "transition", permission: "support.assign",
    additionalPermission: status === undefined ? undefined : "support.status",
    action: status === undefined ? "support.assign" : "support.status",
    id, data: input,
  }, async (tx) => {
    await lockSupportTicket(tx, id);
    const ticket = await readTicketLifecycle(tx, id);
    if (!ticket) throw new ProcurementWriteError(404);
    if (ticket.customer.dataRequests.length > 0) throw new ProcurementWriteError(409);
    const statusChanged = status !== undefined && status !== ticket.status;
    const assignmentChanged = assigneeId !== undefined && assigneeId !== ticket.assignedTo;
    if (statusChanged && !transitions[ticket.status]?.includes(status)) throw new ProcurementWriteError(409);
    if (assignmentChanged && assigneeId && !await findSupportAssignee(tx, assigneeId)) throw new ProcurementWriteError(409);
    if (assignmentChanged && (status ?? ticket.status) === "closed") throw new ProcurementWriteError(409);

    if (!statusChanged && !assignmentChanged) throw new ProcurementWriteError(409);

    const result = await updateTicketLifecycle(tx, id, {
      assignedTo: assignmentChanged ? assigneeId : undefined,
      status: statusChanged ? status : undefined,
      closedAt: statusChanged ? (status === "closed" ? new Date() : null) : undefined,
    });
    if (statusChanged) {
      if (assignmentChanged) await recordStaffMutation(tx, actor.userId, "support.assign", `support-tickets/${id}`);
      await queueSupportInboxNotice(tx, ticket.customer, `support.status:${id}:${randomUUID()}`, statusNotice[status]);
    }
    return result;
  });
}
