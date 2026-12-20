import type { Prisma } from "../../generated/prisma/client.ts";
import { publicProduct } from "../products/services/publication.service.ts";
import { CartError, type CartOwner } from "./cart-owner.ts";

export async function findCart(tx: Prisma.TransactionClient, owner: CartOwner) {
  const cart = await tx.cart.findFirst({ where: { ...owner, status: "open" }, select: { id: true, guestExpiresAt: true } });
  if (owner.guestHash && (!cart || !cart.guestExpiresAt || cart.guestExpiresAt <= new Date())) throw new CartError(403);
  return cart;
}

export async function loadCartPricingRows(tx: Prisma.TransactionClient, cartId: string, at: Date) {
  const cart = await tx.cart.findUniqueOrThrow({
    where: { id: cartId },
    select: { id: true, lines: { select: { id: true, variantId: true, quantity: true }, orderBy: [{ createdAt: "asc" }, { id: "asc" }] } },
  });
  const variants = await tx.variant.findMany({
    where: { id: { in: cart.lines.map((line) => line.variantId) }, active: true, price: { isNot: null }, product: publicProduct(at) },
    select: { id: true, sku: true, productId: true, price: { select: { regular: true, sale: true, startsAt: true, endsAt: true } }, stock: { where: { warehouse: { active: true } }, select: { onHand: true, reserved: true } } },
  });
  return { cart, variants };
}
