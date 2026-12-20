import type { Prisma, PrismaClient } from "../../generated/prisma/client.ts";
import { publicProduct } from "../products/services/publication.service.ts";

export async function listWishlistItems(prisma: PrismaClient, customerId: string, page: number, limit: number, at: Date) {
  const where = { customerId: customerId, product: publicProduct(at) };
  const [rows, total] = await prisma.$transaction([
    prisma.wishlist.findMany({
      where,
      orderBy: [{ createdAt: "desc" }, { id: "asc" }],
      skip: (page - 1) * limit,
      take: limit,
      select: { productId: true, product: { select: { slug: true, names: true } } },
    }),
    prisma.wishlist.count({ where }),
  ], { isolationLevel: "RepeatableRead" });
  return { rows, total };
}

export function findWishlistProduct(tx: Prisma.TransactionClient, productId: string, at: Date) {
  return tx.product.findFirst({ where: { id: productId, ...publicProduct(at) }, select: { id: true } });
}

export function insertWishlistItem(tx: Prisma.TransactionClient, customerId: string, productId: string) {
  return tx.wishlist.createMany({ data: { customerId, productId }, skipDuplicates: true });
}

export function deleteWishlistItem(prisma: PrismaClient, customerId: string, productId: string) {
  return prisma.wishlist.deleteMany({ where: { customerId, productId } });
}
