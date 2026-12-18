import { randomUUID } from "node:crypto";
import type { PrismaClient } from "../../generated/prisma/client.ts";
import type { RegisterInput } from "./schemas/register.schema.ts";
import { hashPassword } from "./services/password.service.ts";

export async function registerCustomer(prisma: PrismaClient, input: RegisterInput): Promise<boolean> {
  const passwordHash = await hashPassword(input.password);
  const userId = randomUUID();

  return prisma.$transaction(async (transaction) => {
    const result = await transaction.user.createMany({
      data: {
        id: userId,
        email: input.email,
        passwordHash,
        kind: "CUSTOMER",
        status: "PENDING_VERIFICATION",
      },
      skipDuplicates: true,
    });

    if (result.count === 1) {
      await transaction.customer.create({
        data: {
          userId,
          name: input.name,
          phone: input.phone,
          locale: "bn",
          preferences: {},
        },
      });
    }

    return result.count === 1;
  });
}
