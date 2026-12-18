import { createHash, createHmac, randomUUID } from "node:crypto";
import { logger } from "../../../config/logger.config.ts";
import type { Prisma, PrismaClient } from "../../../generated/prisma/client.ts";
import { saveAccountEvent } from "../../../infrastructure/outbox/outbox.service.ts";

export type SendVerification = (email: string, token: string) => Promise<void>;

export interface VerificationDelivery {
  key: Uint8Array;
  send?: SendVerification;
}

export interface PendingVerification {
  eventId: string;
  tokenId: string;
}

const purpose = "EMAIL_VERIFICATION";
const pending = { kind: "CUSTOMER", status: "PENDING_VERIFICATION", verifiedAt: null };
const expiryMs = 24 * 60 * 60 * 1000;
const resendIntervalMs = 60 * 1000;

function digest(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

export function verificationProof(key: Uint8Array, tokenId: string): string {
  return createHmac("sha256", key).update(`email-verification:${tokenId}`).digest("base64url");
}

export async function stageEmailVerification(
  transaction: Prisma.TransactionClient,
  userId: string,
  key: Uint8Array,
  now = new Date(),
): Promise<PendingVerification> {
  const tokenId = randomUUID();
  await transaction.token.create({
    data: {
      id: tokenId, userId, purpose,
      digest: digest(verificationProof(key, tokenId)),
      expiresAt: new Date(now.getTime() + expiryMs),
    },
  });
  const event = await saveAccountEvent(transaction, { kind: "account.verification_requested", userId, tokenId });
  return { eventId: event.id, tokenId };
}

export function deliverStagedVerification(
  prisma: PrismaClient,
  delivery: VerificationDelivery,
  email: string,
  staged: PendingVerification,
): void {
  if (!delivery.send) return;
  void delivery.send(email, verificationProof(delivery.key, staged.tokenId))
    .then(async () => {
      await prisma.outbox.update({
        where: { id: staged.eventId },
        data: { sentAt: new Date(), attempts: { increment: 1 } },
      });
    })
    .catch(async () => {
      logger.error("Verification email delivery failed");
      try {
        await prisma.outbox.update({
          where: { id: staged.eventId },
          data: { attempts: { increment: 1 } },
        });
      } catch {
        logger.error("Verification delivery status could not be recorded");
      }
    });
}

export async function resendEmailVerification(
  prisma: PrismaClient,
  delivery: VerificationDelivery,
  email: string,
): Promise<void> {
  const staged = await prisma.$transaction(async (transaction) => {
    const [user] = await transaction.$queryRaw<{ id: string }[]>`
      SELECT id FROM users
      WHERE email = ${email} AND kind = ${pending.kind} AND status = ${pending.status}
        AND verified_at IS NULL
      FOR UPDATE
    `;
    if (!user) return;

    const now = new Date();
    const recent = await transaction.token.findFirst({
      where: { userId: user.id, purpose, createdAt: { gt: new Date(now.getTime() - resendIntervalMs) } },
      select: { id: true },
    });
    if (recent) return;

    await transaction.token.updateMany({
      where: { userId: user.id, purpose, usedAt: null },
      data: { usedAt: now },
    });
    return stageEmailVerification(transaction, user.id, delivery.key, now);
  });
  if (staged) deliverStagedVerification(prisma, delivery, email, staged);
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
    await saveAccountEvent(transaction, { kind: "account.email_verified", userId: user.id });
    return true;
  });
}
