import { parseCookie } from "cookie";
import express from "express";
import { rateLimit } from "express-rate-limit";
import { hasValidCsrfProof, issueCsrfProof } from "../../common/middleware/csrf.middleware.ts";
import type { PrismaClient } from "../../generated/prisma/client.ts";
import { loginSchema } from "./schemas/login.schema.ts";
import { authenticateAccount } from "./services/login.service.ts";
import { CartMergeError, guestCookieName, mergeGuestOnLogin } from "../cart/cart-merge.service.ts";
import { createSession, revokeSession, rotateSession } from "./services/session.service.ts";
import {
  accessLifetimeMs,
  type AccountKind,
  readAccessSession,
  signAccessToken,
} from "./services/token.service.ts";

export interface SessionConfig {
  origins: ReadonlyMap<string, AccountKind>;
  key: Uint8Array;
  secureCookies: boolean;
}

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

export function createSessionRouter(prisma: PrismaClient, config: SessionConfig): express.Router {
  const router = express.Router();
  const limit = rateLimit({
    windowMs: 60_000,
    limit: 30,
    standardHeaders: "draft-8",
    legacyHeaders: false,
    message: { error: { code: "RATE_LIMITED", message: "Retry later" } },
  });

  function browserOrigin(request: express.Request, response: express.Response, next: express.NextFunction) {
    const origin = request.get("origin");
    const kind = origin ? config.origins.get(origin) : undefined;
    if (!origin || !kind) {
      response.status(403).json(accessError);
      return;
    }

    response.vary("Origin");
    response.set("Access-Control-Allow-Origin", origin);
    response.set("Access-Control-Allow-Credentials", "true");
    response.set("Cache-Control", "no-store");
    response.locals.accountKind = kind;
    next();
  }

  function requireCsrf(request: express.Request, response: express.Response, next: express.NextFunction) {
    const kind = response.locals.accountKind as AccountKind;
    if (!hasValidCsrfProof(request, kind, config.key)) {
      response.status(403).json(accessError);
      return;
    }
    next();
  }

  router.options(["/csrf", "/me", "/login", "/staff/login", "/refresh", "/logout"], browserOrigin, (_request, response) => {
    response.set("Access-Control-Allow-Methods", "GET, POST");
    response.set("Access-Control-Allow-Headers", "Content-Type, X-CSRF-Token");
    response.sendStatus(204);
  });

  router.get("/csrf", browserOrigin, limit, (request, response) => {
    const kind = response.locals.accountKind as AccountKind;
    const csrfToken = issueCsrfProof(request, response, kind, config.key, config.secureCookies);
    response.json({ csrfToken });
  });

  router.get("/me", browserOrigin, limit, async (request, response) => {
    const kind = response.locals.accountKind as AccountKind;
    const access = parseCookie(request.get("cookie") ?? "")[scopedCookie(kind, "access")];
    const session = access ? await readAccessSession(prisma, config.key, access, kind) : null;
    if (!session) {
      response.status(403).json(accessError);
      return;
    }

    const user = await prisma.user.findUnique({
      where: { id: session.userId, kind, status: "ACTIVE" },
      select: {
        id: true,
        displayName: true,
        customer: { select: { name: true } },
        roles: {
          select: { role: { select: { permissions: { select: { permission: { select: { code: true } } } } } } },
        },
      },
    });
    const name = kind === "STAFF" ? user?.displayName : user?.customer?.name;
    if (!user || !name || (kind === "STAFF" && user.roles.length === 0)) {
      response.status(403).json(accessError);
      return;
    }

    const permissions = kind === "STAFF"
      ? [...new Set(user.roles.flatMap(({ role }) => role.permissions.map(({ permission }) => permission.code)))].sort()
      : [];
    response.json({ id: user.id, name, permissions });
  });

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

  const json = express.json({ limit: "8kb" });
  router.post("/login", browserOrigin, limit, requireCsrf, json, login("CUSTOMER"));
  router.post("/staff/login", browserOrigin, limit, requireCsrf, json, login("STAFF"));

  router.post("/refresh", browserOrigin, limit, requireCsrf, async (request, response) => {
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
  });

  router.post("/logout", browserOrigin, limit, requireCsrf, async (request, response) => {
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
  });

  return router;
}
