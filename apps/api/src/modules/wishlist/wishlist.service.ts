import type { PrismaClient } from "../../generated/prisma/client.ts";
import { localizedProductText } from "../products/localized-product-text.ts";
import { findWishlistProduct, insertWishlistItem, listWishlistItems } from "./wishlist.repository.ts";

export async function getWishlist(prisma: PrismaClient, customerId: string, page: number, limit: number, locale: "en" | "bn") {
  const { rows, total } = await listWishlistItems(prisma, customerId, page, limit, new Date());
  return {
    items: rows.map(({ productId, product }) => ({
      productId, name: localizedProductText(product.names, locale), slug: product.slug,
    })),
    page, limit, total,
  };
}

export function saveWishlistItem(prisma: PrismaClient, customerId: string, productId: string) {
  return prisma.$transaction(async (tx) => {
    const product = await findWishlistProduct(tx, productId, new Date());
    if (!product) return null;
    await insertWishlistItem(tx, customerId, product.id);
    return { productId: product.id };
  });
}
