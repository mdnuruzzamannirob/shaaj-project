import { randomBytes } from "node:crypto";
import { verify } from "@node-rs/argon2";
import type { PrismaClient } from "../../../generated/prisma/client.ts";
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
