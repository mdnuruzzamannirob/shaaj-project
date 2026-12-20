import { SignJWT, jwtVerify } from "jose";
import type { SessionConfig } from "../../../config/jwt.config.ts";

const issuer = "shaaj-api";
const audience = "shaaj-guest-receipt";
export const receiptMaxAge = 30 * 24 * 60 * 60 * 1000;
export const guestReceiptCookie = "shaaj_guest_receipt";

export async function signGuestReceipt(config: SessionConfig, orderId: string) {
  const proof = await new SignJWT({})
    .setProtectedHeader({ alg: "HS256" })
    .setIssuer(issuer)
    .setAudience(audience)
    .setSubject(orderId)
    .setExpirationTime(Math.floor((Date.now() + receiptMaxAge) / 1000))
    .sign(config.key);
  return proof;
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
