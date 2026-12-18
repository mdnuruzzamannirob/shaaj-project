import { createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import type { Request, Response } from "express";
import { parseCookie } from "cookie";
import type { AccountKind } from "../../modules/auth/services/token.service.ts";

const proofPattern = /^[A-Za-z0-9_-]{43}$/;
const cookieLifetimeMs = 7 * 24 * 60 * 60 * 1000;

function cookieName(kind: AccountKind): string {
  return kind === "STAFF" ? "staff_csrf" : "customer_csrf";
}

function browserSeed(request: Request, kind: AccountKind): string | undefined {
  const proof = parseCookie(request.get("cookie") ?? "")[cookieName(kind)];
  return proof && proofPattern.test(proof) ? proof : undefined;
}

function signProof(seed: string, kind: AccountKind, key: Uint8Array): string {
  return createHmac("sha256", key).update(`csrf:${kind}:${seed}`).digest("base64url");
}

export function issueCsrfProof(
  request: Request,
  response: Response,
  kind: AccountKind,
  key: Uint8Array,
  secure: boolean,
  rotate = false,
): string {
  const existing = rotate ? undefined : browserSeed(request, kind);
  const seed = existing ?? randomBytes(32).toString("base64url");

  if (!existing) {
    response.cookie(cookieName(kind), seed, {
      httpOnly: true,
      secure,
      sameSite: "lax",
      path: "/api/v1",
      maxAge: cookieLifetimeMs,
    });
  }

  return signProof(seed, kind, key);
}

export function hasValidCsrfProof(request: Request, kind: AccountKind, key: Uint8Array): boolean {
  const seed = browserSeed(request, kind);
  const actual = request.get("x-csrf-token");
  if (!seed || !actual || !proofPattern.test(actual)) return false;
  return timingSafeEqual(Buffer.from(actual), Buffer.from(signProof(seed, kind, key)));
}
