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
