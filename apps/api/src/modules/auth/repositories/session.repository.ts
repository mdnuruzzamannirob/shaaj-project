import type { PrismaClient } from "../../../generated/prisma/client.ts";

export async function findSessionProfile(prisma: PrismaClient, userId: string, kind: "CUSTOMER" | "STAFF") {
  return prisma.user.findUnique({
    where: { id: userId, kind, status: "ACTIVE" },
    select: {
      id: true,
      displayName: true,
      customer: { select: { name: true } },
      roles: {
        select: { role: { select: { permissions: { select: { permission: { select: { code: true } } } } } } },
      },
    },
  });
}
