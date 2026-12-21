import { createHash } from "node:crypto";
import { closeAbandonedEpisodes } from "./repositories/abandoned-cart.repository.ts";
import type { Prisma } from "../../generated/prisma/client.ts";

export const guestCookieName = "shaaj_guest_cart";
export const guestProofPattern = /^[A-Za-z0-9_-]{43}$/;
export const guestProofHash = (proof: string) => createHash("sha256").update(proof).digest("hex");

export class CartMergeError extends Error {
  readonly status: 403 | 409;
  constructor(status: 403 | 409) { super("Cart merge rejected"); this.status = status; }
}

export async function mergeGuestCartTx(tx: Prisma.TransactionClient, customerId: string, proof: string): Promise<string> {
  if (!guestProofPattern.test(proof)) throw new CartMergeError(403);
  const guestHash = guestProofHash(proof);
  const owners = [JSON.stringify({ customerId }), JSON.stringify({ guestHash })].sort();
  for (const owner of owners) {
    await tx.$queryRaw`SELECT 1 FROM pg_advisory_xact_lock(hashtextextended(${owner}, 0))`;
  }
  const guest = await tx.cart.findUnique({ where: { guestHash }, include: { lines: true, merge: true } });
  if (!guest || !guest.guestExpiresAt || guest.guestExpiresAt <= new Date()) throw new CartMergeError(403);
  let target = await tx.cart.findFirst({ where: { customerId, status: "open" }, select: { id: true } });
  if (guest.status === "merged") {
    if (guest.merge?.customerId !== customerId || !target) throw new CartMergeError(403);
    return target.id;
  }
  if (guest.status !== "open") throw new CartMergeError(403);
  const now = new Date();
  target ??= await tx.cart.create({ data: { customerId, status: "open", lastActivityAt: now }, select: { id: true } });
  const existing = await tx.cartLine.findMany({ where: { cartId: target.id }, select: { variantId: true, quantity: true } });
  const quantities = new Map(existing.map((line) => [line.variantId, line.quantity]));
  for (const line of guest.lines) {
    const combined = (quantities.get(line.variantId) ?? 0) + line.quantity;
    if (combined > 2_147_483_647) throw new CartMergeError(409);
    quantities.set(line.variantId, combined);
  }
  if (quantities.size > 1000) throw new CartMergeError(409);
  for (const line of guest.lines) {
    await tx.cartLine.upsert({
      where: { cartId_variantId: { cartId: target.id, variantId: line.variantId } },
      create: { cartId: target.id, variantId: line.variantId, quantity: line.quantity },
      update: { quantity: { increment: line.quantity } },
    });
  }
  await tx.cart.update({ where: { id: target.id }, data: { lastActivityAt: now } });
  await tx.cart.update({ where: { id: guest.id }, data: { status: "merged", lastActivityAt: now } });
  await closeAbandonedEpisodes(tx, guest.id, "merged");
  await closeAbandonedEpisodes(tx, target.id, "resumed");
  await tx.cartMerge.create({ data: { guestCartId: guest.id, customerId } });
  return target.id;
}

export async function mergeGuestOnLogin(tx: Prisma.TransactionClient, userId: string, proof: string) {
  const customer = await tx.customer.findUnique({ where: { userId }, select: { id: true } });
  if (!customer) throw new CartMergeError(403);
  return mergeGuestCartTx(tx, customer.id, proof);
}
