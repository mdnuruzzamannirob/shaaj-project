import type { Prisma } from "../../../generated/prisma/client.ts";

export async function lockDeletionSubject(tx: Prisma.TransactionClient, customerId: string) {
  const owner = JSON.stringify({ customerId });
  await tx.$queryRaw`SELECT 1 FROM pg_advisory_xact_lock(hashtextextended(${owner}, 0))`;
  const [subject] = await tx.$queryRaw<{ userId: string }[]>`
    SELECT customers.user_id AS "userId" FROM customers JOIN users ON users.id = customers.user_id
    WHERE customers.id = ${customerId}::uuid AND users.status = 'ACTIVE' AND users.verified_at IS NOT NULL
    FOR UPDATE OF customers
  `;
  if (!subject) return null;
  await tx.$queryRaw`SELECT id FROM orders WHERE customer_id = ${customerId}::uuid ORDER BY id FOR UPDATE`;
  await tx.$queryRaw`SELECT id FROM support_tickets WHERE customer_id = ${customerId}::uuid ORDER BY id FOR UPDATE`;
  await tx.$queryRaw`SELECT id FROM carts WHERE customer_id = ${customerId}::uuid ORDER BY id FOR UPDATE`;
  await tx.$queryRaw`
    SELECT id FROM notifications WHERE user_id = ${subject.userId}::uuid
      AND status IN ('queued', 'sending') ORDER BY id FOR UPDATE
  `;
  return subject;
}

export async function hasDeletionObligations(tx: Prisma.TransactionClient, customerId: string, userId: string) {
  const order = await tx.order.findFirst({
    where: { customerId, OR: [
      { status: { notIn: ["cancelled", "delivered", "returned", "partially_returned"] } },
      { shipments: { some: { status: { notIn: ["cancelled", "delivered", "returned"] } } } },
      { lines: { some: { returns: { some: { OR: [
        { status: { notIn: ["cancelled", "rejected", "completed", "inspected"] } },
        { status: "inspected", AND: [
          { OR: [{ refund: null }, { refund: { is: { status: { notIn: ["refunded", "rejected"] } } } }] },
          { OR: [{ exchange: null }, { exchange: { is: { status: { not: "completed" } } } }] },
        ] },
        { exchange: { is: { status: { notIn: ["completed", "rejected"] } } } },
      ] } } } } },
      { payments: { some: { OR: [
        { status: "review" },
        { refunds: { some: { status: { notIn: ["refunded", "rejected"] } } } },
      ] } } },
    ] }, select: { id: true },
  });
  if (order) return true;

  const ticket = await tx.supportTicket.findFirst({
    where: { customerId, status: { not: "closed" } }, select: { id: true },
  });
  if (ticket) return true;

  const reminder = await tx.abandonedCart.findFirst({
    where: { cart: { customerId }, reminderState: "sending" }, select: { id: true },
  });
  if (reminder) return true;

  return Boolean(await tx.notification.findFirst({
    where: { userId, status: "sending" }, select: { id: true },
  }));
}

export async function anonymizeDeletionSubject(
  tx: Prisma.TransactionClient, customerId: string, userId: string,
  credentials: { email: string; passwordHash: string }, now: Date,
) {
  await tx.user.update({
    where: { id: userId },
    data: { ...credentials, status: "DISABLED", verifiedAt: null, displayName: null },
  });
  await tx.session.updateMany({ where: { userId, revokedAt: null }, data: { revokedAt: now } });
  await tx.token.updateMany({ where: { userId, usedAt: null }, data: { usedAt: now } });
  await tx.customer.update({
    where: { id: customerId }, data: { name: "Deleted customer", phone: "", preferences: {} },
  });
  await tx.address.updateMany({
    where: { customerId },
    data: { recipient: "", phone: "", street: "", deletedAt: now, isDefault: false },
  });
  await tx.quote.updateMany({
    where: { cart: { customerId }, order: null },
    data: { address: {}, expiresAt: now },
  });
  await tx.supportMessage.updateMany({
    where: { ticket: { customerId, status: "closed" } }, data: { body: "[removed]" },
  });
  await tx.supportTicket.updateMany({
    where: { customerId, status: "closed" }, data: { subject: "[removed]", assignedTo: null },
  });
  await tx.abandonedCart.updateMany({
    where: { cart: { customerId } }, data: { recoveryDigest: null, expiresAt: null },
  });
  await tx.abandonedCart.updateMany({
    where: { cart: { customerId }, reminderState: { in: ["queued", "not_queued"] } },
    data: { reminderState: "suppressed" },
  });
  await tx.notification.updateMany({
    where: { userId, status: "queued" }, data: { status: "suppressed", nextAttemptAt: null },
  });
}
