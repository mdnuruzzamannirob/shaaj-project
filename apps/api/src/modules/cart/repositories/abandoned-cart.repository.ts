import type { Prisma } from "../../../generated/prisma/client.ts";

export async function claimInactiveCart(database: Prisma.TransactionClient, cutoff: Date, at: Date) {
  const [cart] = await database.$queryRaw<{ id: string; lastActivityAt: Date }[]>`
    SELECT c.id, c.last_activity_at AS "lastActivityAt" FROM carts c
    WHERE c.status = 'open' AND c.last_activity_at <= ${cutoff}
      AND (c.customer_id IS NOT NULL OR (c.guest_hash IS NOT NULL AND c.guest_expires_at > ${at}))
      AND EXISTS (SELECT 1 FROM cart_lines l WHERE l.cart_id = c.id)
      AND NOT EXISTS (SELECT 1 FROM abandoned_carts a WHERE a.cart_id = c.id AND a.activity_at = c.last_activity_at)
    ORDER BY c.last_activity_at, c.id LIMIT 1 FOR UPDATE OF c SKIP LOCKED
  `;
  return cart;
}
export function insertInactiveEpisode(database: Prisma.TransactionClient, cart: { id: string; lastActivityAt: Date }, at: Date) {
  return database.abandonedCart.create({ data: { cartId: cart.id, activityAt: cart.lastActivityAt, status: "detected", detectedAt: at } });
}
export function closeAbandonedEpisodes(database: Prisma.TransactionClient, cartId: string, status: "resumed" | "merged" | "converted" | "expired") {
  return database.abandonedCart.updateMany({ where: { cartId, status: "detected" }, data: { status, recoveryDigest: null, expiresAt: null } });
}
export async function expireInactiveGuestEpisodes(database: Prisma.TransactionClient, at: Date) {
  return database.$executeRaw`
    WITH expired AS (
      SELECT c.id FROM carts c WHERE c.customer_id IS NULL AND c.guest_expires_at <= ${at}
        AND EXISTS (SELECT 1 FROM abandoned_carts a WHERE a.cart_id = c.id AND a.status = 'detected')
      ORDER BY c.guest_expires_at, c.id LIMIT 25 FOR UPDATE OF c SKIP LOCKED
    ) UPDATE abandoned_carts a SET status = 'expired', recovery_digest = NULL, expires_at = NULL
      FROM expired WHERE a.cart_id = expired.id AND a.status = 'detected'
  `;
}
export async function listAbandonedCarts(database: Prisma.TransactionClient,
  query: { status?: string; from?: string; to?: string; page: number; limit: number }) {
  const where: Prisma.AbandonedCartWhereInput = {
    status: query.status, cart: { status: { not: "converted" } },
    detectedAt: { gte: query.from ? new Date(query.from) : undefined, lte: query.to ? new Date(query.to) : undefined },
  };
  const [items, total] = await Promise.all([
    database.abandonedCart.findMany({ where, select: {
      id: true, cartId: true, status: true, activityAt: true, detectedAt: true, reminderState: true, remindedAt: true, recoveredAt: true,
    }, orderBy: [{ detectedAt: "desc" }, { id: "asc" }], skip: (query.page - 1) * query.limit, take: query.limit }),
    database.abandonedCart.count({ where }),
  ]);
  return { items, total, page: query.page, limit: query.limit };
}

export function findReminderEpisode(database: Prisma.TransactionClient, id: string) {
  return database.abandonedCart.findUnique({
    where: { id },
    include: { cart: { include: { customer: { include: { user: {
      select: { status: true, verifiedAt: true, email: true },
    } } }, _count: { select: { lines: true } } } } },
  });
}

export async function lockReminderCart(database: Prisma.TransactionClient, episodeId: string) {
  await database.$queryRaw`
    SELECT c.id FROM carts c JOIN abandoned_carts a ON a.cart_id = c.id
    WHERE a.id = ${episodeId}::uuid FOR UPDATE OF c
  `;
}

export function updateReminder(database: Prisma.TransactionClient, id: string, data: Prisma.AbandonedCartUpdateInput) {
  return database.abandonedCart.update({ where: { id }, data, select: { id: true } });
}

export async function nextQueuedReminder(database: Prisma.TransactionClient) {
  const [row] = await database.$queryRaw<{ id: string }[]>`
    SELECT a.id FROM abandoned_carts a JOIN carts c ON c.id = a.cart_id
    WHERE a.reminder_state = 'queued'
    ORDER BY a.reminder_queued_at, a.id LIMIT 1 FOR UPDATE OF c SKIP LOCKED
  `;
  return row;
}

export function findRecentReminder(database: Prisma.TransactionClient, customerId: string, cutoff: Date, excludeId?: string) {
  return database.abandonedCart.findFirst({ where: {
    id: { not: excludeId }, cart: { customerId },
    OR: excludeId ? [{ remindedAt: { gt: cutoff } }]
      : [{ reminderQueuedAt: { gt: cutoff } }, { remindedAt: { gt: cutoff } }],
  }, select: { id: true } });
}

export function flagExpiredReminderClaims(database: Prisma.TransactionClient, cutoff: Date) {
  return database.abandonedCart.updateMany({
    where: { reminderState: "sending", reminderQueuedAt: { lte: cutoff } },
    data: { reminderState: "review", recoveryDigest: null, expiresAt: null },
  });
}

export function finishReminder(database: Prisma.TransactionClient, id: string, reminderState: "sent" | "review") {
  return database.abandonedCart.updateMany({
    where: { id, reminderState: "sending" },
    data: { reminderState, remindedAt: reminderState === "sent" ? new Date() : undefined },
  });
}

export async function lockRecoverableEpisode(database: Prisma.TransactionClient, cartId: string, digest: string) {
  const [episode] = await database.$queryRaw<{ id: string }[]>`
    SELECT a.id
    FROM abandoned_carts a JOIN carts c ON c.id = a.cart_id
    WHERE c.id = ${cartId}::uuid AND a.recovery_digest = ${digest}
      AND c.status = 'open' AND a.status = 'detected'
      AND a.activity_at = c.last_activity_at
      AND a.expires_at > CURRENT_TIMESTAMP
      AND (c.customer_id IS NOT NULL OR c.guest_expires_at > CURRENT_TIMESTAMP)
      AND EXISTS (SELECT 1 FROM cart_lines l WHERE l.cart_id = c.id)
    FOR UPDATE OF c, a
  `;
  return episode;
}

export function markEpisodeRecovered(database: Prisma.TransactionClient, id: string, cartId: string, now: Date) {
  return database.abandonedCart.update({
    where: { id },
    data: {
      status: "recovered", recoveredAt: now, recoveryDigest: null, expiresAt: null,
      cart: { update: { where: { id: cartId }, data: { lastActivityAt: now } } },
    },
  });
}
