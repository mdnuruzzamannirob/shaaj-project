import { parseCookie } from "cookie";
import type { Request } from "express";
import type { Prisma, PrismaClient } from "../../generated/prisma/client.ts";
import type { SessionConfig } from "../auth/session.routes.ts";
import { readAccessSession } from "../auth/services/token.service.ts";
import { guestCookieName, guestProofHash, guestProofPattern } from "./cart-merge.service.ts";

export type CartOwner = { customerId: string; guestHash?: never } | { guestHash: string; customerId?: never };

export async function ownerFor(request: Request, prisma: PrismaClient, config: SessionConfig): Promise<CartOwner | null> {
  const cookies = parseCookie(request.get("cookie") ?? "");
  if (cookies.shaaj_customer_access) {
    const session = await readAccessSession(prisma, config.key, cookies.shaaj_customer_access, "CUSTOMER");
    if (!session) throw new CartError(403);
    const customer = await prisma.customer.findUnique({ where: { userId: session.userId }, select: { id: true } });
    if (!customer) throw new CartError(403);
    return { customerId: customer.id };
  }
  const proof = cookies[guestCookieName];
  if (proof !== undefined) {
    if (!guestProofPattern.test(proof)) throw new CartError(403);
    return { guestHash: guestProofHash(proof) };
  }
  return null;
}

export class CartError extends Error {
  readonly status: 403 | 404 | 409;
  constructor(status: 403 | 404 | 409) { super("Cart request rejected"); this.status = status; }
}

export async function findCart(tx: Prisma.TransactionClient, owner: CartOwner) {
  const cart = await tx.cart.findFirst({ where: { ...owner, status: "open" }, select: { id: true, guestExpiresAt: true } });
  if (owner.guestHash && (!cart || !cart.guestExpiresAt || cart.guestExpiresAt <= new Date())) throw new CartError(403);
  return cart;
}

