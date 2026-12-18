import { randomUUID } from "node:crypto";
import type { PrismaClient } from "../../generated/prisma/client.ts";
import { saveAccountEvent } from "../../infrastructure/outbox/outbox.service.ts";
import type { RegisterInput } from "./schemas/register.schema.ts";
import { stageEmailVerification, type PendingVerification } from "./services/email-verification.service.ts";
import { hashPassword } from "./services/password.service.ts";

export async function registerCustomer(
  prisma: PrismaClient,
  input: RegisterInput,
  verificationKey?: Uint8Array,
): Promise<PendingVerification | undefined> {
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
    if (result.count === 0) return;

    await transaction.customer.create({
      data: {
        userId, name: input.name, phone: input.phone, locale: "bn", preferences: {},
      },
    });
    await saveAccountEvent(transaction, { kind: "account.registered", userId });
    if (verificationKey) return stageEmailVerification(transaction, userId, verificationKey);
  });
}
