import { parseCookie } from "cookie";
import type { RequestHandler } from "express";
import express from "express";
import { randomBytes } from "node:crypto";
import { z } from "zod";
import type { SessionConfig } from "../../config/jwt.config.ts";
import type { PrismaClient } from "../../generated/prisma/client.ts";
import { CartMergeError, guestProofHash, guestCookieName as proofName } from "./cart-merge.service.ts";
import { CartError, ownerFor } from "./cart-owner.ts";
import { recoverCartInput } from "./schemas/recover-cart.schema.ts";
import { getCart, guestLifetimeMs, mergeCart as mergeOwnedCart, recoverCart as redeemRecoveryLink, removeCartItem, saveCartItem } from "./cart.service.ts";

const invalid = { error: { code: "INVALID_INPUT", message: "Check request fields" } };

const denied = { error: { code: "ACCESS_DENIED", message: "Access denied" } };

const missing = { error: { code: "NOT_FOUND", message: "Record unavailable" } };

const conflict = { error: { code: "CONFLICT", message: "Refresh before retrying" } };

const idSchema = z.uuid().transform((value) => value.toLowerCase());

const quantitySchema = z.strictObject({ quantity: z.int().min(1).max(999) });

function clearInvalidGuest(request: express.Request, response: express.Response, config: SessionConfig) {
  const cookies = parseCookie(request.get("cookie") ?? "");
  if (cookies[proofName] && !cookies.shaaj_customer_access) {
    response.clearCookie(proofName, { httpOnly: true, secure: config.secureCookies, sameSite: "lax", path: "/api/v1" });
  }
}

export function createCartController(prisma: PrismaClient, config: SessionConfig) {
  const readCart: RequestHandler = async (request, response) => {
    try {
      const owner = await ownerFor(prisma, config.key, parseCookie(request.get("cookie") ?? ""));
      const result = await getCart(prisma, owner);
      response.json(result);
    } catch (error) {
      if (!(error instanceof CartError)) throw error;
      if (error.status === 403) clearInvalidGuest(request, response, config);
      response.status(error.status).json(denied);
    }
  };

  const mergeCart: RequestHandler = async (request, response) => {
    const key = z.string().trim().min(1).max(100).safeParse(request.get("Idempotency-Key"));
    if (!key.success) { response.status(400).json(invalid); return; }
    try {
      const owner = await ownerFor(prisma, config.key, parseCookie(request.get("cookie") ?? ""));
      if (!owner?.customerId) throw new CartError(403);
      const proof = parseCookie(request.get("cookie") ?? "")[proofName];
      const result = await mergeOwnedCart(prisma, owner.customerId, key.data, proof);
      if (proof) response.clearCookie(proofName, { httpOnly: true, secure: config.secureCookies, sameSite: "lax", path: "/api/v1" });
      response.json(result);
    } catch (error) {
      if (!(error instanceof CartError) && !(error instanceof CartMergeError)) throw error;
      response.status(error.status).json(error.status === 409 ? conflict : denied);
    }
  };

  const recoverCart: RequestHandler = async (request, response) => {
    const input = recoverCartInput.safeParse(request.body);
    const key = z.string().trim().min(1).max(100).safeParse(request.get("Idempotency-Key"));
    if (!input.success || !key.success) { response.status(400).json(invalid); return; }
    try {
      const owner = await ownerFor(prisma, config.key, parseCookie(request.get("cookie") ?? ""));
      if (!owner) throw new CartError(403);
      response.json(await redeemRecoveryLink(prisma, owner, key.data, input.data.token));
    } catch (error) {
      if (!(error instanceof CartError)) throw error;
      response.status(error.status).json(error.status === 409 ? conflict : denied);
    }
  };

  const saveItem: RequestHandler = async (request, response) => {
    const id = idSchema.safeParse(request.params.id);
    const input = quantitySchema.safeParse(request.body);
    if (!id.success || !input.success) { response.status(400).json(invalid); return; }
    try {
      let owner = await ownerFor(prisma, config.key, parseCookie(request.get("cookie") ?? ""));
      const proof = owner ? null : randomBytes(32).toString("base64url");
      if (!owner && proof) owner = { guestHash: guestProofHash(proof) };
      if (!owner) throw new CartError(403);
      const selected = owner;
      const result = await saveCartItem(prisma, selected, Boolean(proof), id.data, input.data.quantity);
      const guestProof = proof ?? (selected.guestHash ? parseCookie(request.get("cookie") ?? "")[proofName] : undefined);
      if (guestProof) response.cookie(proofName, guestProof, { httpOnly: true, secure: config.secureCookies, sameSite: "lax", path: "/api/v1", maxAge: guestLifetimeMs });
      response.json(result);
    } catch (error) {
      if (!(error instanceof CartError)) throw error;
      if (error.status === 403) clearInvalidGuest(request, response, config);
      response.status(error.status).json(error.status === 404 ? missing : error.status === 409 ? conflict : denied);
    }
  };

  const removeItem: RequestHandler = async (request, response) => {
    const id = idSchema.safeParse(request.params.id);
    if (!id.success) { response.status(400).json(invalid); return; }
    try {
      const owner = await ownerFor(prisma, config.key, parseCookie(request.get("cookie") ?? ""));
      if (!owner) throw new CartError(403);
      await removeCartItem(prisma, owner, id.data);
      const guestProof = owner.guestHash ? parseCookie(request.get("cookie") ?? "")[proofName] : undefined;
      if (guestProof) response.cookie(proofName, guestProof, { httpOnly: true, secure: config.secureCookies, sameSite: "lax", path: "/api/v1", maxAge: guestLifetimeMs });
      response.json({ message: "Request accepted" });
    } catch (error) {
      if (!(error instanceof CartError)) throw error;
      if (error.status === 403) clearInvalidGuest(request, response, config);
      response.status(error.status).json(error.status === 404 ? missing : denied);
    }
  };

  return { readCart, mergeCart, recoverCart, saveItem, removeItem };
}
