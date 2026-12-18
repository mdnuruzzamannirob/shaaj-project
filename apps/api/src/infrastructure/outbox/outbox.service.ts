import type { Prisma } from "../../generated/prisma/client.ts";

type AccountEvent =
  | { kind: "account.registered" | "account.email_verified"; userId: string }
  | { kind: "account.verification_requested"; userId: string; tokenId: string };

export async function saveAccountEvent(
  transaction: Prisma.TransactionClient,
  event: AccountEvent,
) {
  const eventKey = `${event.kind}:${"tokenId" in event ? event.tokenId : event.userId}`;
  return transaction.outbox.create({
    data: { eventKey, kind: event.kind, payload: event },
    select: { id: true },
  });
}
