import { createHash, randomBytes } from "node:crypto";
import { logger } from "../../../config/logger.config.ts";
import type { PrismaClient } from "../../../generated/prisma/client.ts";

export type SendVerification = (email: string, token: string) => Promise<void>;

const purpose = "EMAIL_VERIFICATION";
const pending = { kind: "CUSTOMER", status: "PENDING_VERIFICATION", verifiedAt: null };
const expiryMs = 24 * 60 * 60 * 1000;
const resendIntervalMs = 60 * 1000;

function digest(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

export async function sendEmailVerification(
  prisma: PrismaClient,
  send: SendVerification,
  email: string,
): Promise<void> {
  const token = await prisma.$transaction(async (transaction) => {
    const [user] = await transaction.$queryRaw<{ id: string }[]>`
      SELECT id FROM users
      WHERE email = ${email} AND kind = ${pending.kind} AND status = ${pending.status}
        AND verified_at IS NULL
      FOR UPDATE
    `;
    if (!user) return;

    const now = new Date();
    const recent = await transaction.token.findFirst({
      where: {
        userId: user.id,
        purpose,
        createdAt: { gt: new Date(now.getTime() - resendIntervalMs) },
      },
      select: { id: true },
    });
    if (recent) return;

    const proof = randomBytes(32).toString("base64url");
    await transaction.token.updateMany({
      where: { userId: user.id, purpose, usedAt: null },
      data: { usedAt: now },
    });
    await transaction.token.create({
      data: {
        userId: user.id,
        purpose,
        digest: digest(proof),
        expiresAt: new Date(now.getTime() + expiryMs),
      },
    });
    return proof;
  });

  if (token) {
    void send(email, token).catch(() => {
      logger.error("Verification email delivery failed");
    });
  }
}

export async function verifyEmail(prisma: PrismaClient, proof: string): Promise<boolean> {
  return prisma.$transaction(async (transaction) => {
    const token = await transaction.token.findUnique({
      where: { digest: digest(proof), purpose },
      select: { id: true, userId: true },
    });
    if (!token) return false;

    const [user] = await transaction.$queryRaw<{ id: string }[]>`
      SELECT id FROM users
      WHERE id = ${token.userId}::uuid AND kind = ${pending.kind} AND status = ${pending.status}
        AND verified_at IS NULL
      FOR UPDATE
    `;
    if (!user) return false;

    const now = new Date();
    const consumed = await transaction.token.updateMany({
      where: { id: token.id, usedAt: null, expiresAt: { gt: now } },
      data: { usedAt: now },
    });
    if (consumed.count !== 1) return false;

    await transaction.user.update({
      where: { id: user.id },
      data: { status: "ACTIVE", verifiedAt: now },
    });
    return true;
  });
}
