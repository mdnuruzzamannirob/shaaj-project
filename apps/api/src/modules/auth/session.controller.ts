import { parseCookie } from "cookie";
import type { RequestHandler } from "express";
import express from "express";
import { issueCsrfProof } from "../../common/middleware/csrf.middleware.ts";
import type { SessionConfig } from "../../config/jwt.config.ts";
import type { PrismaClient } from "../../generated/prisma/client.ts";
import { CartMergeError, guestCookieName, mergeGuestOnLogin } from "../cart/cart-merge.service.ts";
import { findSessionProfile } from "./repositories/session.repository.ts";
import { loginSchema } from "./schemas/login.schema.ts";
import { authenticateAccount } from "./services/login.service.ts";
import { createSession, revokeSession, rotateSession } from "./services/session.service.ts";
import {
  accessLifetimeMs,
  type AccountKind,
  readAccessSession,
  signAccessToken,
} from "./services/token.service.ts";

const sessionError = { error: { code: "UNAUTHENTICATED", message: "Sign in again" } };

const accessError = { error: { code: "ACCESS_DENIED", message: "Access denied" } };

function scopedCookie(kind: AccountKind, form: "access" | "refresh"): string {
  return `shaaj_${kind.toLowerCase()}_${form}`;
}

function sessionCookieOptions(config: SessionConfig): express.CookieOptions {
  return { httpOnly: true, sameSite: "lax", secure: config.secureCookies, path: "/" };
}

async function writeSessionCookies(
  request: express.Request,
  response: express.Response,
  config: SessionConfig,
  kind: AccountKind,
  session: { id: string; userId: string; expiresAt: Date },
  refresh: string,
): Promise<Date> {
  const now = Date.now();
  const expiresAt = new Date(Math.min(session.expiresAt.getTime(), now + accessLifetimeMs));
  const access = await signAccessToken(config.key, session.userId, session.id, kind, expiresAt);
  const options = sessionCookieOptions(config);
  response.cookie(scopedCookie(kind, "access"), access, { ...options, expires: expiresAt });
  response.cookie(scopedCookie(kind, "refresh"), refresh, { ...options, expires: session.expiresAt });
  issueCsrfProof(request, response, kind, config.key, config.secureCookies, true);
  return expiresAt;
}

export function createSessionController(prisma: PrismaClient, config: SessionConfig) {
  const login = (kind: AccountKind): express.RequestHandler => async (request, response) => {
    if (response.locals.accountKind !== kind) {
      response.status(403).json(accessError);
      return;
    }

    const input = loginSchema.safeParse(request.body);
    if (!input.success) {
      response.status(400).json({ error: { code: "INVALID_INPUT", message: "Check request fields" } });
      return;
    }

    const user = await authenticateAccount(prisma, kind, input.data.email, input.data.password);
    if (!user) {
      response.status(401).json(sessionError);
      return;
    }

    const guestProof = kind === "CUSTOMER" ? parseCookie(request.get("cookie") ?? "")[guestCookieName] : undefined;
    if (guestProof) {
      try {
        await mergeGuestOnLogin(prisma, user.id, guestProof);
      } catch (error) {
        if (!(error instanceof CartMergeError)) throw error;
        if (error.status === 409) {
          response.status(409).json({ error: { code: "CONFLICT", message: "Refresh before retrying" } });
          return;
        }
      }
      response.clearCookie(guestCookieName, { httpOnly: true, secure: config.secureCookies, sameSite: "lax", path: "/api/v1" });
    }

    const { session, refresh } = await createSession(prisma, user.id);
    await writeSessionCookies(request, response, config, kind, session, refresh);
    response.json(user);
  };

  const getCsrf: RequestHandler = (request, response) => {
    const kind = response.locals.accountKind as AccountKind;
    const csrfToken = issueCsrfProof(request, response, kind, config.key, config.secureCookies);
    response.json({ csrfToken });
  };

  const getSession: RequestHandler = async (request, response) => {
    const kind = response.locals.accountKind as AccountKind;
    const access = parseCookie(request.get("cookie") ?? "")[scopedCookie(kind, "access")];
    const session = access ? await readAccessSession(prisma, config.key, access, kind) : null;
    if (!session) {
      response.status(403).json(accessError);
      return;
    }

    const user = await findSessionProfile(prisma, session.userId, kind);
    const name = kind === "STAFF" ? user?.displayName : user?.customer?.name;
    if (!user || !name || (kind === "STAFF" && user.roles.length === 0)) {
      response.status(403).json(accessError);
      return;
    }

    const permissions = kind === "STAFF"
      ? [...new Set(user.roles.flatMap(({ role }) => role.permissions.map(({ permission }) => permission.code)))].sort()
      : [];
    response.json({ id: user.id, name, permissions });
  };

  const refresh: RequestHandler = async (request, response) => {
    const kind = response.locals.accountKind as AccountKind;
    const credentials = parseCookie(request.get("cookie") ?? "");
    const refresh = credentials[scopedCookie(kind, "refresh")];
    const result = refresh ? await rotateSession(prisma, refresh, kind) : null;
    if (!result) {
      response.status(401).json(sessionError);
      return;
    }

    const expiresAt = await writeSessionCookies(request, response, config, kind, result.session, result.refresh);
    response.json({ expiresAt });
  };

  const logout: RequestHandler = async (request, response) => {
    const kind = response.locals.accountKind as AccountKind;
    const access = parseCookie(request.get("cookie") ?? "")[scopedCookie(kind, "access")];
    const session = access ? await readAccessSession(prisma, config.key, access, kind) : null;
    if (!session) {
      response.status(403).json(accessError);
      return;
    }

    await revokeSession(prisma, session.id, session.userId);
    const options = sessionCookieOptions(config);
    response.clearCookie(scopedCookie(kind, "access"), options);
    response.clearCookie(scopedCookie(kind, "refresh"), options);
    issueCsrfProof(request, response, kind, config.key, config.secureCookies, true);
    response.json({ message: "Request accepted" });
  };

  return { getCsrf, getSession, login, refresh, logout };
}
