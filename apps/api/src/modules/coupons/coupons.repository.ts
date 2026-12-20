import type { Prisma, PrismaClient } from "../../generated/prisma/client.ts";

export const selection = { id: true, code: true, rules: true, maxUses: true, startsAt: true, endsAt: true } as const;

export async function listCouponRecords(prisma: PrismaClient, where: Prisma.CouponWhereInput, page: number, limit: number) {
  return prisma.$transaction([
    prisma.coupon.count({ where }),
    prisma.coupon.findMany({
      where, select: selection, orderBy: { code: "asc" }, skip: (page - 1) * limit, take: limit,
    }),
  ]);
}

export async function findCouponRecord(prisma: PrismaClient, id: string) {
  return prisma.coupon.findUnique({ where: { id: id }, select: selection });
}
