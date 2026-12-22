import { randomUUID } from "node:crypto";
import { SignJWT, jwtVerify } from "jose";
import type { PrismaClient } from "../../../generated/prisma/client.ts";
import { hashPassword } from "../../auth/services/password.service.ts";
import { recordStaffMutation } from "../../audit/audit.service.ts";
import { dataRequestResponse } from "../dto/data-request-response.dto.ts";
import {
  createDataRequest, findActiveRequest, findCompletedAccess, findRequestReplay, lockDataRequest,
  lockVerifiedCustomer, readScopedExport, updateRequestResolution,
} from "../repositories/data-requests.repository.ts";

import { anonymizeDeletionSubject, hasDeletionObligations, lockDeletionSubject } from "../repositories/data-deletion.repository.ts";

const exportAudience = "shaaj-privacy-export";
const freshSessionMs = 10 * 60 * 1000;
const downloadLifetimeMs = 5 * 60 * 1000;

export interface PrivacySession {
  id: string;
  userId: string;
  createdAt: Date;
}

export class DataRequestError extends Error {
  readonly status: 403 | 404 | 409;

  constructor(status: 403 | 404 | 409) {
    super("Privacy request could not be completed");
    this.status = status;
  }
}

function requireFreshLogin(session: PrivacySession) {
  const freshUntil = session.createdAt.getTime() + freshSessionMs;
  if (Date.now() >= freshUntil) throw new DataRequestError(403);
  return freshUntil;
}

export function submitDataRequest(
  prisma: PrismaClient, session: PrivacySession, kind: "access" | "deletion", requestKey: string,
) {
  requireFreshLogin(session);
  return prisma.$transaction(async (tx) => {
    const customer = await lockVerifiedCustomer(tx, session.userId);
    if (!customer) throw new DataRequestError(403);

    const previous = await findRequestReplay(tx, customer.id, requestKey);
    if (previous) {
      if (previous.kind !== kind) throw new DataRequestError(409);
      return dataRequestResponse(previous);
    }
    const active = await findActiveRequest(tx, customer.id, kind);
    if (active) throw new DataRequestError(409);

    return dataRequestResponse(await createDataRequest(tx, customer.id, kind, requestKey));
  });
}

export function resolveDataRequest(
  prisma: PrismaClient, id: string, reviewerId: string, resolveKey: string,
  input: { action: "approve" | "reject"; reason: string; retentionReviewed?: true },
) {
  const status = input.action === "approve" ? "completed" : "rejected";
  return prisma.$transaction(async (tx) => {
    const request = await lockDataRequest(tx, id);
    if (!request) throw new DataRequestError(404);
    const deletion = request.kind === "deletion";
    const approvingDeletion = deletion && input.action === "approve";
    if (approvingDeletion !== (input.retentionReviewed === true)) throw new DataRequestError(409);
    if (request.status !== "pending") {
      if (request.reviewerId === reviewerId && request.resolveKey === resolveKey
        && request.status === status && request.reason === input.reason) return dataRequestResponse(request);
      throw new DataRequestError(409);
    }
    if (approvingDeletion) {
      const subject = await lockDeletionSubject(tx, request.customerId);
      if (!subject || await hasDeletionObligations(tx, request.customerId, subject.userId)) throw new DataRequestError(409);
      await anonymizeDeletionSubject(tx, request.customerId, subject.userId, {
        email: `deleted-${randomUUID()}@account.invalid`,
        passwordHash: await hashPassword(randomUUID()),
      }, new Date());
    }

    const resolved = await updateRequestResolution(tx, id, {
      status, reason: input.reason, reviewerId, resolveKey, resolvedAt: new Date(),
    });
    await recordStaffMutation(tx, reviewerId, `privacy.${deletion ? "deletion" : "access"}-${input.action}`, `privacy-requests/${id}`);
    return dataRequestResponse(resolved);
  });
}

export async function issueExportLink(prisma: PrismaClient, key: Uint8Array, session: PrivacySession, id: string) {
  const freshUntil = requireFreshLogin(session);
  if (!await findCompletedAccess(prisma, id, session.userId)) throw new DataRequestError(404);
  const expiry = Math.floor(Math.min(freshUntil, Date.now() + downloadLifetimeMs) / 1000);
  const proof = await new SignJWT({ requestId: id, sessionId: session.id })
    .setProtectedHeader({ alg: "HS256" })
    .setAudience(exportAudience)
    .setSubject(session.userId)
    .setExpirationTime(expiry)
    .sign(key);
  return {
    url: `/api/v1/me/privacy/data-requests/${id}/export?proof=${proof}`,
    expiresAt: new Date(expiry * 1000),
  };
}

export async function downloadScopedExport(
  prisma: PrismaClient, key: Uint8Array, session: PrivacySession, id: string, proof: string,
) {
  requireFreshLogin(session);
  const verified = await jwtVerify(proof, key, {
    algorithms: ["HS256"], audience: exportAudience, subject: session.userId, requiredClaims: ["exp"],
  }).catch(() => null);
  if (!verified || verified.payload.requestId !== id || verified.payload.sessionId !== session.id) {
    throw new DataRequestError(404);
  }
  return prisma.$transaction(async (tx) => {
    const request = await findCompletedAccess(tx, id, session.userId);
    if (!request) throw new DataRequestError(404);
    return { version: 1, generatedAt: new Date(), data: await readScopedExport(tx, request.customerId, session.userId) };
  }, { isolationLevel: "RepeatableRead" });
}
