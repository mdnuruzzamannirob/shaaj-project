import { createHash, randomBytes } from "node:crypto";
import type { Prisma, PrismaClient } from "../../../generated/prisma/client.ts";

import { findSessionProfile } from "../repositories/session.repository.ts";
import { readAccessSession, type AccountKind } from "./token.service.ts";

const refreshLifetimeMs = 7 * 24 * 60 * 60 * 1000;

function hashProof(proof: string): string {
  return createHash("sha256").update(proof).digest("hex");
}

export async function createSession(prisma: Prisma.TransactionClient, userId: string) {
  const refresh = randomBytes(32).toString("base64url");
  const session = await prisma.session.create({
    data: {
      userId,
      expiresAt: new Date(Date.now() + refreshLifetimeMs),
      proofs: { create: { digest: hashProof(refresh) } },
    },
  });
  return { session, refresh };
}

export async function rotateSession(prisma: PrismaClient, input: string, kind: string) {
  return prisma.$transaction(async (transaction) => {
    const digest = hashProof(input);
    const [target] = await transaction.$queryRaw<{ id: string }[]>`
      SELECT sessions.id FROM sessions
      JOIN session_refresh_proofs AS proof ON proof.session_id = sessions.id
      JOIN users ON users.id = sessions.user_id
      WHERE proof.digest = ${digest} AND users.kind = ${kind}
      FOR UPDATE OF sessions
    `;
    if (!target) return null;

    const now = new Date();
    const proof = await transaction.sessionRefresh.findUniqueOrThrow({
      where: { digest },
      include: { session: { include: { user: { include: { _count: { select: { roles: true } } } } } } },
    });
    const session = proof.session;
    if (session.revokedAt || session.expiresAt <= now) return null;
    const eligible = session.user.status === "ACTIVE" && (kind !== "STAFF" || session.user._count.roles > 0);
    if (proof.usedAt || !eligible) {
      await transaction.session.update({
        where: { id: session.id },
        data: { revokedAt: now },
      });
      return null;
    }

    const refresh = randomBytes(32).toString("base64url");
    await transaction.sessionRefresh.update({
      where: { digest },
      data: { usedAt: now },
    });
    await transaction.sessionRefresh.create({
      data: { sessionId: session.id, digest: hashProof(refresh) },
    });
    return { session, refresh };
  });
}

export async function revokeSession(prisma: PrismaClient, sessionId: string, userId: string): Promise<void> {
  await prisma.session.updateMany({
    where: { id: sessionId, userId, revokedAt: null },
    data: { revokedAt: new Date() },
  });
}

export async function getAccountSessionProfile(
  prisma: PrismaClient, key: Uint8Array, access: string, kind: AccountKind,
) {
  const session = await readAccessSession(prisma, key, access, kind);
  if (!session) return null;

  const user = await findSessionProfile(prisma, session.userId, kind);
  const name = kind === "STAFF" ? user?.displayName : user?.customer?.name;
  if (!user || !name || (kind === "STAFF" && user.roles.length === 0)) return null;

  const permissions = kind === "STAFF"
    ? [...new Set(user.roles.flatMap(({ role }) => role.permissions.map(({ permission }) => permission.code)))].sort()
    : [];
  return { id: user.id, name, permissions };
}
