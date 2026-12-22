import type { Prisma, PrismaClient } from "../../generated/prisma/client.ts";
import { publicProduct } from "../products/services/publication.service.ts";
import { priceCartLines } from "./cart-calculator.service.ts";
import { guestProofHash, mergeGuestCartTx } from "./cart-merge.service.ts";
import { CartError, type CartOwner } from "./cart-owner.ts";
import { closeAbandonedEpisodes, lockRecoverableEpisode, markEpisodeRecovered } from "./repositories/abandoned-cart.repository.ts";
import { findCart } from "./cart.repository.ts";

export const guestLifetimeMs = 30 * 24 * 60 * 60 * 1000;

async function cartResponse(tx: Prisma.TransactionClient, cartId: string | null) {
  if (!cartId) return { id: null, lines: [], subtotal: 0 };
  const priced = await priceCartLines(tx, cartId, new Date());
  let subtotal = 0n;
  const lines = priced.map(({ variantId, quantity, unitPrice: price, available }) => {
    const unitPrice = price === null ? null : Number(price);
    if (unitPrice !== null && !Number.isSafeInteger(unitPrice)) throw new RangeError("Cart price exceeds safe integer range");
    if (price !== null) subtotal += price * BigInt(quantity);
    return { variantId, quantity, unitPrice, available };
  });
  const total = Number(subtotal);
  if (!Number.isSafeInteger(total)) throw new RangeError("Cart subtotal exceeds safe integer range");
  return { id: cartId, lines, subtotal: total };
}

export async function getCart(prisma: PrismaClient, owner: CartOwner | null) {
  return owner ? await prisma.$transaction(async (tx) => {
    const cart = await findCart(tx, owner);
    return cartResponse(tx, cart?.id ?? null);
  }, { isolationLevel: "RepeatableRead" }) : await cartResponse(prisma, null);
}

export async function mergeCart(prisma: PrismaClient, customerId: string, key: string, proof: string | undefined) {
  const requestHash = proof ? guestProofHash(proof) : "none";
  const scope = `${customerId}:cart:merge`;
  return prisma.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT 1 FROM pg_advisory_xact_lock(hashtextextended(${JSON.stringify([scope, key])}, 0))`;
    const where = { scope_key: { scope, key: key } };
    const previous = await tx.idempotency.findUnique({ where });
    if (previous && previous.expiresAt > new Date()) {
      if (proof && previous.requestHash !== requestHash) throw new CartError(409);
      return previous.result;
    }
    if (previous) await tx.idempotency.delete({ where });
    const cartId = proof
      ? await mergeGuestCartTx(tx, customerId, proof)
      : (await tx.cart.findFirst({ where: { customerId: customerId, status: "open" }, select: { id: true } }))?.id ?? null;
    const result = await cartResponse(tx, cartId);
    await tx.idempotency.create({ data: { scope, key: key, requestHash, result, expiresAt: new Date(Date.now() + 24 * 60 * 60 * 1000) } });
    return result;
  });
}

export function recoverCart(prisma: PrismaClient, owner: CartOwner, key: string, token: string) {
  const digest = guestProofHash(token);
  const scope = `${owner.customerId ?? owner.guestHash}:cart:recover`;
  return prisma.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT 1 FROM pg_advisory_xact_lock(hashtextextended(${JSON.stringify(owner)}, 0))`;
    const guestCart = owner.guestHash ? await findCart(tx, owner) : null;
    const where = { scope_key: { scope, key } };
    const previous = await tx.idempotency.findUnique({ where });
    const now = new Date();
    if (previous && previous.expiresAt > now) {
      if (previous.requestHash !== digest) throw new CartError(409);
      return previous.result;
    }
    if (previous) await tx.idempotency.delete({ where });

    const cart = guestCart ?? await findCart(tx, owner);
    const episode = cart && await lockRecoverableEpisode(tx, cart.id, digest);
    if (!cart || !episode) throw new CartError(409);

    const snapshot = await cartResponse(tx, cart.id);
    const result = {
      ...snapshot, lines: snapshot.lines.map(({ unitPrice, ...line }) => ({ ...line, price: unitPrice })),
    };
    await markEpisodeRecovered(tx, episode.id, cart.id, now);
    await tx.idempotency.create({
      data: { scope, key, requestHash: digest, result, expiresAt: new Date(now.getTime() + 24 * 60 * 60 * 1000) },
    });
    return result;
  });
}

export async function saveCartItem(prisma: PrismaClient, selected: CartOwner, newGuest: boolean, variantId: string, quantity: number) {
  return prisma.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT 1 FROM pg_advisory_xact_lock(hashtextextended(${JSON.stringify(selected)}, 0))`;
    const now = new Date();
    const variant = await tx.variant.findFirst({ where: { id: variantId, active: true, price: { isNot: null }, product: publicProduct(now) }, select: { id: true } });
    if (!variant) throw new CartError(404);
    const cart = newGuest ? null : await findCart(tx, selected);
    const target = cart ?? await tx.cart.create({ data: { ...selected, status: "open", lastActivityAt: now, guestExpiresAt: selected.guestHash ? new Date(now.getTime() + guestLifetimeMs) : null }, select: { id: true } });
    const existing = await tx.cartLine.findUnique({ where: { cartId_variantId: { cartId: target.id, variantId: variantId } }, select: { id: true } });
    if (!existing && await tx.cartLine.count({ where: { cartId: target.id } }) >= 100) throw new CartError(409);
    await tx.cartLine.upsert({ where: { cartId_variantId: { cartId: target.id, variantId: variantId } }, create: { cartId: target.id, variantId: variantId, quantity: quantity }, update: { quantity: quantity } });
    await tx.cart.update({ where: { id: target.id }, data: { lastActivityAt: now, ...(selected.guestHash ? { guestExpiresAt: new Date(now.getTime() + guestLifetimeMs) } : {}) } });
    await closeAbandonedEpisodes(tx, target.id, "resumed");
    return cartResponse(tx, target.id);
  });
}

export async function removeCartItem(prisma: PrismaClient, owner: CartOwner, variantId: string) {
  await prisma.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT 1 FROM pg_advisory_xact_lock(hashtextextended(${JSON.stringify(owner)}, 0))`;
    const cart = await findCart(tx, owner);
    if (!cart) throw new CartError(404);
    const removed = await tx.cartLine.deleteMany({ where: { cartId: cart.id, variantId: variantId } });
    if (!removed.count) throw new CartError(404);
    const now = new Date();
    await tx.cart.update({ where: { id: cart.id }, data: { lastActivityAt: now, ...(owner.guestHash ? { guestExpiresAt: new Date(now.getTime() + guestLifetimeMs) } : {}) } });
    await closeAbandonedEpisodes(tx, cart.id, "resumed");
  });
}
