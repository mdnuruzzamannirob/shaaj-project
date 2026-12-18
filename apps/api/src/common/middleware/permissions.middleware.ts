import { parseCookie } from "cookie";
import type { RequestHandler } from "express";
import type { PrismaClient } from "../../generated/prisma/client.ts";
import type { SessionConfig } from "../../modules/auth/session.routes.ts";
import { hasValidCsrfProof } from "./csrf.middleware.ts";
import { readAccessSession } from "../../modules/auth/services/token.service.ts";

export const accessDenied = { error: { code: "ACCESS_DENIED", message: "Access denied" } };

export function requireStaffPermission(
  prisma: PrismaClient,
  config: SessionConfig,
  permissionCode: string,
  write = false,
): RequestHandler {
  return async (request, response, next) => {
    response.set("Cache-Control", "no-store");
    const origin = request.get("origin");
    if ((write && !origin) || (origin && config.origins.get(origin) !== "STAFF")) {
      response.status(403).json(accessDenied);
      return;
    }
    if (origin) {
      response.vary("Origin");
      response.set("Access-Control-Allow-Origin", origin);
      response.set("Access-Control-Allow-Credentials", "true");
    }

    if (write && !hasValidCsrfProof(request, "STAFF", config.key)) {
      response.status(403).json(accessDenied);
      return;
    }

    const access = parseCookie(request.get("cookie") ?? "").shaaj_staff_access;
    const session = access ? await readAccessSession(prisma, config.key, access, "STAFF") : null;
    if (!session) {
      response.status(403).json(accessDenied);
      return;
    }

    const permission = await prisma.rolePermission.findFirst({
      where: {
        permission: { code: permissionCode },
        role: { users: { some: { userId: session.userId } } },
      },
      select: { id: true },
    });
    if (!permission) {
      response.status(403).json(accessDenied);
      return;
    }

    response.locals.staffActor = { userId: session.userId, sessionId: session.id };
    next();
  };
}
