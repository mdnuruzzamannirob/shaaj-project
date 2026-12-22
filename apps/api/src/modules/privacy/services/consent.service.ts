import type { Prisma, PrismaClient } from "../../../generated/prisma/client.ts";
import { privacyPolicySchema } from "../../settings/schemas/update-settings.schema.ts";

export const consentPurposes = ["cart_recovery"] as const;
export type ConsentPurpose = typeof consentPurposes[number];

export class PrivacyRequestError extends Error {
  readonly status: 403 | 409 | 503;

  constructor(status: 403 | 409 | 503) {
    super("Consent request could not be completed");
    this.status = status;
  }
}

export async function currentPolicyVersion(transaction: Prisma.TransactionClient): Promise<string> {
  const row = await transaction.setting.findUnique({
    where: { key: "privacy-policy", public: true },
    select: { value: true },
  });
  const policy = privacyPolicySchema.safeParse(row?.value);
  const version = policy.data?.version;
  if (!version || !await transaction.privacyPolicyVersion.findUnique({ where: { version }, select: { version: true } })) {
    throw new PrivacyRequestError(503);
  }
  return version;
}

export async function latestConsent(
  transaction: Prisma.TransactionClient,
  customerId: string,
  purpose: ConsentPurpose,
  policyVersion: string,
) {
  return transaction.consentEvent.findFirst({
    where: { customerId, purpose, policyVersion },
    orderBy: { sequence: "desc" },
    select: { granted: true },
  });
}

export async function readPreferences(prisma: PrismaClient, userId: string) {
  return prisma.$transaction(async (transaction) => {
    await transaction.$queryRaw`SELECT 1 FROM pg_advisory_xact_lock_shared(102717, 17)`;
    const customer = await transaction.customer.findUnique({ where: { userId }, select: { id: true } });
    if (!customer) throw new PrivacyRequestError(403);
    const policyVersion = await currentPolicyVersion(transaction);

    const purposes = await Promise.all(consentPurposes.map(async (purpose) => ({
      purpose,
      granted: (await latestConsent(transaction, customer.id, purpose, policyVersion))?.granted ?? false,
    })));
    return { policyVersion, purposes };
  });
}

export async function recordPreference(
  prisma: PrismaClient,
  userId: string,
  purpose: ConsentPurpose,
  input: { granted: boolean; policyVersion: string },
) {
  return prisma.$transaction(async (transaction) => {
    await transaction.$queryRaw`SELECT 1 FROM pg_advisory_xact_lock_shared(102717, 17)`;
    const [customer] = await transaction.$queryRaw<{ id: string }[]>`
      SELECT id FROM customers WHERE user_id = ${userId}::uuid FOR UPDATE
    `;
    if (!customer) throw new PrivacyRequestError(403);

    const policyVersion = await currentPolicyVersion(transaction);
    if (policyVersion !== input.policyVersion) throw new PrivacyRequestError(409);

    const latest = await latestConsent(transaction, customer.id, purpose, policyVersion);
    if ((latest?.granted ?? false) !== input.granted) {
      await transaction.consentEvent.create({
        data: { customerId: customer.id, purpose, policyVersion, granted: input.granted, source: "account" },
      });
    }
    return { purpose, granted: input.granted };
  });
}
