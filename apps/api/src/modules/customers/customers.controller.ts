import { parseCookie } from "cookie";
import type { RequestHandler } from "express";
import type { SessionConfig } from "../../config/jwt.config.ts";
import type { PrismaClient } from "../../generated/prisma/client.ts";
import { readAccessSession } from "../auth/services/token.service.ts";
import { findCustomerProfile } from "./customers.repository.ts";

const denied = { error: { code: "ACCESS_DENIED", message: "Access denied" } };

export function createCustomersController(prisma: PrismaClient, config: SessionConfig) {
  const getProfile: RequestHandler = async (request, response) => {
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

    const customer = await findCustomerProfile(prisma, session.userId);
    if (!customer) {
      response.status(403).json(denied);
      return;
    }

    response.json({ id: customer.id, name: customer.name, phone: customer.phone, email: customer.user.email });
  };

  return { getProfile };
}
