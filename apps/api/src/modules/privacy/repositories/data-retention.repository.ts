import { Prisma } from "../../../generated/prisma/client.ts";
import type { RetentionCategory } from "../policies/data-retention.policy.ts";

const eligibleTokens = (cutoff: Date) => Prisma.sql`
  SELECT id FROM tokens
  WHERE upper(purpose) IN ('EMAIL_VERIFICATION', 'PASSWORD_RESET')
    AND (expires_at <= ${cutoff} OR used_at <= ${cutoff})
`;

const eligibleRefreshProofs = (cutoff: Date, at: Date) => Prisma.sql`
  SELECT proof.digest FROM session_refresh_proofs proof
  JOIN sessions s ON s.id = proof.session_id
  WHERE LEAST(s.expires_at, s.revoked_at, proof.used_at) <= ${cutoff}
    AND LEAST(s.expires_at, s.revoked_at) <= ${at}
`;

const eligibleRecoveryProofs = (cutoff: Date) => Prisma.sql`
  SELECT id FROM abandoned_carts
  WHERE recovery_digest IS NOT NULL AND expires_at <= ${cutoff}
    AND reminder_state <> 'sending'
`;

const eligibleVisits = (cutoff: Date) => Prisma.sql`
  SELECT id FROM visits WHERE created_at <= ${cutoff}
`;

const guestCartReferences = Prisma.sql`
  EXISTS (SELECT 1 FROM quotes q WHERE q.cart_id = c.id)
  OR EXISTS (SELECT 1 FROM cart_merges m WHERE m.guest_cart_id = c.id)
  OR EXISTS (SELECT 1 FROM abandoned_carts a WHERE a.cart_id = c.id)
`;
const eligibleGuestCarts = (cutoff: Date) => Prisma.sql`
  SELECT c.id FROM carts c
  WHERE c.customer_id IS NULL AND c.guest_expires_at <= ${cutoff}
    AND (c.guest_hash IS NOT NULL OR NOT (${guestCartReferences}))
`;

async function count(db: Prisma.TransactionClient, selected: Prisma.Sql) {
  const [row] = await db.$queryRaw<{ count: bigint }[]>`SELECT count(*) FROM (${selected}) AS eligible`;
  return Number(row?.count ?? 0n);
}

export function countRetentionCategory(
  db: Prisma.TransactionClient, category: RetentionCategory, proofCutoff: Date, visitCutoff: Date, at: Date,
) {
  switch (category) {
    case "tokens": return count(db, eligibleTokens(proofCutoff));
    case "refreshProofs": return count(db, eligibleRefreshProofs(proofCutoff, at));
    case "recoveryProofs": return count(db, eligibleRecoveryProofs(proofCutoff));
    case "guestCarts": return count(db, eligibleGuestCarts(proofCutoff));
    case "visits": return count(db, eligibleVisits(visitCutoff));
  }
}

async function cleanGuestCarts(db: Prisma.TransactionClient, cutoff: Date, limit: number) {
  const carts = await db.$queryRaw<{ id: string }[]>`
    ${eligibleGuestCarts(cutoff)} ORDER BY c.guest_expires_at, c.id LIMIT ${limit} FOR UPDATE OF c SKIP LOCKED
  `;
  if (carts.length === 0) return 0;
  const remove = await db.$queryRaw<{ id: string }[]>`
    SELECT c.id FROM carts c WHERE c.id IN (${Prisma.join(carts.map(({ id }) => Prisma.sql`${id}::uuid`))})
      AND NOT (${guestCartReferences})
  `;
  const removing = new Set(remove.map(({ id }) => id));
  const ids = remove.map(({ id }) => id);
  const retained = carts.filter(({ id }) => !removing.has(id)).map(({ id }) => id);
  await db.cartLine.deleteMany({ where: { cartId: { in: ids } } });
  const deleted = await db.cart.deleteMany({ where: { id: { in: ids } } });
  const cleared = await db.cart.updateMany({
    where: { id: { in: retained }, guestHash: { not: null } }, data: { guestHash: null },
  });
  return deleted.count + cleared.count;
}

export function cleanRetentionCategory(
  db: Prisma.TransactionClient, category: RetentionCategory, proofCutoff: Date, visitCutoff: Date, at: Date, limit: number,
) {
  switch (category) {
    case "tokens": return db.$executeRaw`
      DELETE FROM tokens WHERE id IN (
        ${eligibleTokens(proofCutoff)} ORDER BY expires_at, id LIMIT ${limit} FOR UPDATE SKIP LOCKED
      )
    `;
    case "refreshProofs": return db.$executeRaw`
      DELETE FROM session_refresh_proofs WHERE digest IN (
        ${eligibleRefreshProofs(proofCutoff, at)}
        ORDER BY proof.created_at, proof.digest LIMIT ${limit} FOR UPDATE OF proof SKIP LOCKED
      )
    `;
    case "recoveryProofs": return db.$executeRaw`
      UPDATE abandoned_carts SET recovery_digest = NULL, expires_at = NULL WHERE id IN (
        ${eligibleRecoveryProofs(proofCutoff)} ORDER BY expires_at, id LIMIT ${limit} FOR UPDATE SKIP LOCKED
      )
    `;
    case "guestCarts": return cleanGuestCarts(db, proofCutoff, limit);
    case "visits": return db.$executeRaw`
      DELETE FROM visits WHERE id IN (
        ${eligibleVisits(visitCutoff)} ORDER BY created_at, id LIMIT ${limit} FOR UPDATE SKIP LOCKED
      )
    `;
  }
}
