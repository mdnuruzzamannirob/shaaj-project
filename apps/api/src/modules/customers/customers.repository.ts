import type { PrismaClient } from "../../generated/prisma/client.ts";

export async function findCustomerProfile(prisma: PrismaClient, userId: string) {
  return prisma.customer.findUnique({
    where: { userId: userId },
    select: { id: true, name: true, phone: true, user: { select: { email: true } } },
  });
}
