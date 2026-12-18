import { parseCookie } from "cookie";
import express from "express";
import type { PrismaClient } from "../../generated/prisma/client.ts";
import type { SessionConfig } from "../auth/session.routes.ts";
import { readAccessSession } from "../auth/services/token.service.ts";

const denied = { error: { code: "ACCESS_DENIED", message: "Access denied" } };

export function createCustomersRouter(prisma: PrismaClient, config: SessionConfig): express.Router {
  const router = express.Router();

  router.get("/", async (request, response) => {
    response.set("Cache-Control", "no-store");
    const origin = request.get("origin");
    if (origin && config.origins.get(origin) !== "CUSTOMER") {
      response.status(403).json(denied);
      return;
    }
    if (origin) {
      response.vary("Origin");
      response.set("Access-Control-Allow-Origin", origin);
      response.set("Access-Control-Allow-Credentials", "true");
    }

    const access = parseCookie(request.get("cookie") ?? "").shaaj_customer_access;
    const session = access ? await readAccessSession(prisma, config.key, access, "CUSTOMER") : null;
    if (!session) {
      response.status(403).json(denied);
      return;
    }

    const customer = await prisma.customer.findUnique({
      where: { userId: session.userId },
      select: { id: true, name: true, phone: true, user: { select: { email: true } } },
    });
    if (!customer) {
      response.status(403).json(denied);
      return;
    }

    response.json({ id: customer.id, name: customer.name, phone: customer.phone, email: customer.user.email });
  });

  return router;
}
