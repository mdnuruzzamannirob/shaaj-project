import type { PrismaClient } from "../../generated/prisma/client.ts";
import { readAccessSession } from "../auth/services/token.service.ts";
import { guestCookieName, guestProofHash, guestProofPattern } from "./cart-merge.service.ts";

export type CartOwner = { customerId: string; guestHash?: never } | { guestHash: string; customerId?: never };

export async function ownerFor(
  prisma: PrismaClient,
  key: Uint8Array,
  cookies: Record<string, string | undefined>,
): Promise<CartOwner | null> {
  if (cookies.shaaj_customer_access) {
    const session = await readAccessSession(prisma, key, cookies.shaaj_customer_access, "CUSTOMER");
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
