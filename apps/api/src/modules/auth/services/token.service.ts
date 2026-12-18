import { SignJWT, jwtVerify } from "jose";
import type { PrismaClient } from "../../../generated/prisma/client.ts";

const issuer = "shaaj-api";
const audience = "shaaj-session";
export const accessLifetimeMs = 15 * 60 * 1000;

export type AccountKind = "CUSTOMER" | "STAFF";

export async function signAccessToken(
  key: Uint8Array,
  userId: string,
  sessionId: string,
  kind: AccountKind,
  expiresAt: Date,
): Promise<string> {
  return new SignJWT({ sessionId, kind })
    .setProtectedHeader({ alg: "HS256" })
    .setIssuer(issuer)
    .setAudience(audience)
    .setSubject(userId)
    .setIssuedAt()
    .setExpirationTime(Math.floor(expiresAt.getTime() / 1000))
    .sign(key);
}

export async function readAccessSession(
  prisma: PrismaClient,
  key: Uint8Array,
  token: string,
  kind: AccountKind,
) {
  let claims;
  try {
    const { payload } = await jwtVerify(token, key, {
      algorithms: ["HS256"],
      issuer,
      audience,
      requiredClaims: ["sub", "exp"],
    });
    claims = payload;
  } catch {
    return null;
  }

  if (typeof claims.sub !== "string" || typeof claims.sessionId !== "string" || claims.kind !== kind) {
    return null;
  }

  return prisma.session.findFirst({
    where: {
      id: claims.sessionId,
      userId: claims.sub,
      revokedAt: null,
      expiresAt: { gt: new Date() },
      user: {
        kind,
        status: "ACTIVE",
        roles: kind === "STAFF" ? { some: {} } : undefined,
      },
    },
  });
}
