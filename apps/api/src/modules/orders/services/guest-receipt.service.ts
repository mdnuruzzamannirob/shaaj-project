import { SignJWT, jwtVerify } from "jose";
import type { Response } from "express";
import type { SessionConfig } from "../../auth/session.routes.ts";

const issuer = "shaaj-api";
const audience = "shaaj-guest-receipt";
const maxAge = 30 * 24 * 60 * 60 * 1000;
export const guestReceiptCookie = "shaaj_guest_receipt";

export async function issueGuestReceipt(response: Response, config: SessionConfig, orderId: string) {
  const proof = await new SignJWT({})
    .setProtectedHeader({ alg: "HS256" })
    .setIssuer(issuer)
    .setAudience(audience)
    .setSubject(orderId)
    .setExpirationTime(Math.floor((Date.now() + maxAge) / 1000))
    .sign(config.key);
  response.cookie(guestReceiptCookie, proof, {
    httpOnly: true, secure: config.secureCookies, sameSite: "lax", maxAge,
    path: `/api/v1/orders/${orderId}`,
  });
}

export async function verifyGuestReceipt(proof: string | undefined, config: SessionConfig, orderId: string) {
  if (!proof) return false;
  try {
    const { payload } = await jwtVerify(proof, config.key, {
      algorithms: ["HS256"], issuer, audience, subject: orderId, requiredClaims: ["exp"],
    });
    return payload.sub === orderId;
  } catch {
    return false;
  }
}
