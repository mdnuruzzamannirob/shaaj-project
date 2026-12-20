import { randomBytes } from "node:crypto";
import { parseCookie } from "cookie";
import express from "express";
import { rateLimit } from "express-rate-limit";
import { z } from "zod";
import { hasValidCsrfProof } from "../../common/middleware/csrf.middleware.ts";
import type { Prisma, PrismaClient } from "../../generated/prisma/client.ts";
import type { SessionConfig } from "../auth/session.routes.ts";
import { publicProduct } from "../products/services/publication.service.ts";
import { CartMergeError, guestCookieName as proofName, guestProofHash, mergeGuestCartTx } from "./cart-merge.service.ts";
import { CartError, findCart, ownerFor } from "./cart-owner.ts";
import { priceCartLines } from "./cart-pricing.ts";
const guestLifetimeMs = 30 * 24 * 60 * 60 * 1000;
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

async function cartResponse(tx: Prisma.TransactionClient, cartId: string | null) {
  if (!cartId) return { id: null, lines: [], subtotal: 0 };
  const priced = await priceCartLines(tx, cartId, new Date());
  let subtotal = 0n;
  const lines = priced.map(({ variantId, quantity, unitPrice: price, available }) => {
    const unitPrice = price === null ? null : Number(price);
    if (unitPrice !== null && !Number.isSafeInteger(unitPrice)) throw new RangeError("Cart price exceeds safe integer range");
    if (price !== null) subtotal += price * BigInt(quantity);
    return { variantId, quantity, unitPrice, available };
  });
  const total = Number(subtotal);
  if (!Number.isSafeInteger(total)) throw new RangeError("Cart subtotal exceeds safe integer range");
  return { id: cartId, lines, subtotal: total };
}

export function createCartRouter(prisma: PrismaClient, config: SessionConfig): express.Router {
  const router = express.Router();
  const limit = rateLimit({ windowMs: 60_000, limit: 120, standardHeaders: "draft-8", legacyHeaders: false });
  router.use(limit, (request, response, next) => {
    const origin = request.get("origin");
    if (!origin || config.origins.get(origin) !== "CUSTOMER") { response.status(403).json(denied); return; }
    response.vary("Origin");
    response.set("Access-Control-Allow-Origin", origin);
    response.set("Access-Control-Allow-Credentials", "true");
    response.set("Cache-Control", "no-store");
    if (!["GET", "OPTIONS"].includes(request.method) && !hasValidCsrfProof(request, "CUSTOMER", config.key)) {
      response.status(403).json(denied); return;
    }
    next();
  });
  router.options(["/", "/items/:id", "/merge"], (_request, response) => {
    response.set("Access-Control-Allow-Methods", "GET, POST, PUT, DELETE");
    response.set("Access-Control-Allow-Headers", "Content-Type, X-CSRF-Token, Idempotency-Key");
    response.sendStatus(204);
  });
  router.get("/", async (request, response) => {
    try {
      const owner = await ownerFor(request, prisma, config);
      const result = owner ? await prisma.$transaction(async (tx) => {
        const cart = await findCart(tx, owner);
        return cartResponse(tx, cart?.id ?? null);
      }, { isolationLevel: "RepeatableRead" }) : await cartResponse(prisma, null);
      response.json(result);
    } catch (error) {
      if (!(error instanceof CartError)) throw error;
      if (error.status === 403) clearInvalidGuest(request, response, config);
      response.status(error.status).json(denied);
    }
  });
  router.post("/merge", async (request, response) => {
    const key = z.string().trim().min(1).max(100).safeParse(request.get("Idempotency-Key"));
    if (!key.success) { response.status(400).json(invalid); return; }
    try {
      const owner = await ownerFor(request, prisma, config);
      if (!owner?.customerId) throw new CartError(403);
      const proof = parseCookie(request.get("cookie") ?? "")[proofName];
      const requestHash = proof ? guestProofHash(proof) : "none";
      const scope = `${owner.customerId}:cart:merge`;
      const result = await prisma.$transaction(async (tx) => {
        await tx.$queryRaw`SELECT 1 FROM pg_advisory_xact_lock(hashtextextended(${JSON.stringify([scope, key.data])}, 0))`;
        const where = { scope_key: { scope, key: key.data } };
        const previous = await tx.idempotency.findUnique({ where });
        if (previous && previous.expiresAt > new Date()) {
          if (proof && previous.requestHash !== requestHash) throw new CartError(409);
          return previous.result;
        }
        if (previous) await tx.idempotency.delete({ where });
        const cartId = proof
          ? await mergeGuestCartTx(tx, owner.customerId, proof)
          : (await tx.cart.findFirst({ where: { customerId: owner.customerId, status: "open" }, select: { id: true } }))?.id ?? null;
        const result = await cartResponse(tx, cartId);
        await tx.idempotency.create({ data: { scope, key: key.data, requestHash, result, expiresAt: new Date(Date.now() + 24 * 60 * 60 * 1000) } });
        return result;
      });
      if (proof) response.clearCookie(proofName, { httpOnly: true, secure: config.secureCookies, sameSite: "lax", path: "/api/v1" });
      response.json(result);
    } catch (error) {
      if (!(error instanceof CartError) && !(error instanceof CartMergeError)) throw error;
      response.status(error.status).json(error.status === 409 ? conflict : denied);
    }
  });
  router.put("/items/:id", express.json({ limit: "1kb" }), async (request, response) => {
    const id = idSchema.safeParse(request.params.id);
    const input = quantitySchema.safeParse(request.body);
    if (!id.success || !input.success) { response.status(400).json(invalid); return; }
    try {
      let owner = await ownerFor(request, prisma, config);
      const proof = owner ? null : randomBytes(32).toString("base64url");
      if (!owner && proof) owner = { guestHash: guestProofHash(proof) };
      if (!owner) throw new CartError(403);
      const selected = owner;
      const result = await prisma.$transaction(async (tx) => {
        await tx.$queryRaw`SELECT 1 FROM pg_advisory_xact_lock(hashtextextended(${JSON.stringify(selected)}, 0))`;
        const now = new Date();
        const variant = await tx.variant.findFirst({ where: { id: id.data, active: true, price: { isNot: null }, product: publicProduct(now) }, select: { id: true } });
        if (!variant) throw new CartError(404);
        const cart = proof ? null : await findCart(tx, selected);
        const target = cart ?? await tx.cart.create({ data: { ...selected, status: "open", lastActivityAt: now, guestExpiresAt: selected.guestHash ? new Date(now.getTime() + guestLifetimeMs) : null }, select: { id: true } });
        const existing = await tx.cartLine.findUnique({ where: { cartId_variantId: { cartId: target.id, variantId: id.data } }, select: { id: true } });
        if (!existing && await tx.cartLine.count({ where: { cartId: target.id } }) >= 100) throw new CartError(409);
        await tx.cartLine.upsert({ where: { cartId_variantId: { cartId: target.id, variantId: id.data } }, create: { cartId: target.id, variantId: id.data, quantity: input.data.quantity }, update: { quantity: input.data.quantity } });
        await tx.cart.update({ where: { id: target.id }, data: { lastActivityAt: now, ...(selected.guestHash ? { guestExpiresAt: new Date(now.getTime() + guestLifetimeMs) } : {}) } });
        return cartResponse(tx, target.id);
      });
      const guestProof = proof ?? (selected.guestHash ? parseCookie(request.get("cookie") ?? "")[proofName] : undefined);
      if (guestProof) response.cookie(proofName, guestProof, { httpOnly: true, secure: config.secureCookies, sameSite: "lax", path: "/api/v1", maxAge: guestLifetimeMs });
      response.json(result);
    } catch (error) {
      if (!(error instanceof CartError)) throw error;
      if (error.status === 403) clearInvalidGuest(request, response, config);
      response.status(error.status).json(error.status === 404 ? missing : error.status === 409 ? conflict : denied);
    }
  });
  router.delete("/items/:id", async (request, response) => {
    const id = idSchema.safeParse(request.params.id);
    if (!id.success) { response.status(400).json(invalid); return; }
    try {
      const owner = await ownerFor(request, prisma, config);
      if (!owner) throw new CartError(403);
      await prisma.$transaction(async (tx) => {
        await tx.$queryRaw`SELECT 1 FROM pg_advisory_xact_lock(hashtextextended(${JSON.stringify(owner)}, 0))`;
        const cart = await findCart(tx, owner);
        if (!cart) throw new CartError(404);
        const removed = await tx.cartLine.deleteMany({ where: { cartId: cart.id, variantId: id.data } });
        if (!removed.count) throw new CartError(404);
        const now = new Date();
        await tx.cart.update({ where: { id: cart.id }, data: { lastActivityAt: now, ...(owner.guestHash ? { guestExpiresAt: new Date(now.getTime() + guestLifetimeMs) } : {}) } });
      });
      const guestProof = owner.guestHash ? parseCookie(request.get("cookie") ?? "")[proofName] : undefined;
      if (guestProof) response.cookie(proofName, guestProof, { httpOnly: true, secure: config.secureCookies, sameSite: "lax", path: "/api/v1", maxAge: guestLifetimeMs });
      response.json({ message: "Request accepted" });
    } catch (error) {
      if (!(error instanceof CartError)) throw error;
      if (error.status === 403) clearInvalidGuest(request, response, config);
      response.status(error.status).json(error.status === 404 ? missing : denied);
    }
  });
  return router;
}
