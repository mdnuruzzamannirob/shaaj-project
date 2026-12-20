import { randomBytes } from "node:crypto";
import { verify } from "@node-rs/argon2";
import type { PrismaClient } from "../../../generated/prisma/client.ts";
import { CartMergeError, mergeGuestOnLogin } from "../../cart/cart-merge.service.ts";
import { createSession } from "./session.service.ts";
import { hashPassword } from "./password.service.ts";
import type { AccountKind } from "./token.service.ts";

const dummyHash = hashPassword(randomBytes(32).toString("hex"));

export async function authenticateAccount(
  prisma: PrismaClient,
  kind: AccountKind,
  email: string,
  password: string,
) {
  const user = await prisma.user.findUnique({
    where: { email, kind, status: "ACTIVE" },
    select: {
      id: true,
      passwordHash: true,
      displayName: true,
      customer: { select: { name: true } },
      _count: { select: { roles: true } },
    },
  });

  const passwordMatches = await verify(user?.passwordHash ?? await dummyHash, password);
  if (!passwordMatches || !user) return null;

  const name = kind === "STAFF" ? user.displayName : user.customer?.name;
  if (!name || (kind === "STAFF" && user._count.roles === 0)) return null;

  return { id: user.id, name };
}

export async function signInAccount(
  prisma: PrismaClient, kind: AccountKind, email: string, password: string, guestProof?: string,
) {
  const user = await authenticateAccount(prisma, kind, email, password);
  if (!user) return null;

  if (kind !== "CUSTOMER" || !guestProof) {
    return { user, ...await createSession(prisma, user.id) };
  }

  return prisma.$transaction(async (tx) => {
    try {
      await mergeGuestOnLogin(tx, user.id, guestProof);
    } catch (error) {
      if (!(error instanceof CartMergeError) || error.status !== 403) throw error;
    }
    return { user, ...await createSession(tx, user.id) };
  });
}
