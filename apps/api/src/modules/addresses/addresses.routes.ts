import { parseCookie } from "cookie";
import express from "express";
import { z } from "zod";
import { hasValidCsrfProof } from "../../common/middleware/csrf.middleware.ts";
import { searchablePagination } from "../../common/schemas/pagination.schema.ts";
import type { PrismaClient } from "../../generated/prisma/client.ts";
import type { SessionConfig } from "../auth/session.routes.ts";
import { readAccessSession } from "../auth/services/token.service.ts";
import { AddressRequestError, listAddresses, removeAddress, saveAddress } from "./addresses.service.ts";
import { addressSchema } from "./schemas/address.schema.ts";

const errors = {
  400: { error: { code: "INVALID_INPUT", message: "Check request fields" } },
  403: { error: { code: "ACCESS_DENIED", message: "Access denied" } },
  404: { error: { code: "NOT_FOUND", message: "Record unavailable" } },
  409: { error: { code: "CONFLICT", message: "Refresh before retrying" } },
};

export function createAddressesRouter(prisma: PrismaClient, config: SessionConfig): express.Router {
  const router = express.Router();
  const pagination = searchablePagination.omit({ q: true });

  router.use(async (request, response, next) => {
    response.set("Cache-Control", "no-store");
    const origin = request.get("origin");
    const preflight = request.method === "OPTIONS";
    const write = ["POST", "PATCH", "DELETE"].includes(request.method);
    if (((write || preflight) && !origin) || (origin && config.origins.get(origin) !== "CUSTOMER")) {
      response.status(403).json(errors[403]);
      return;
    }
    if (origin) {
      response.vary("Origin");
      response.set("Access-Control-Allow-Origin", origin);
      response.set("Access-Control-Allow-Credentials", "true");
    }
    if (preflight) {
      response.set("Access-Control-Allow-Methods", "GET, POST, PATCH, DELETE");
      response.set("Access-Control-Allow-Headers", "Content-Type, X-CSRF-Token, Idempotency-Key");
      response.sendStatus(204);
      return;
    }

    const token = parseCookie(request.get("cookie") ?? "").shaaj_customer_access;
    const session = token ? await readAccessSession(prisma, config.key, token, "CUSTOMER") : null;
    if (!session || (write && !hasValidCsrfProof(request, "CUSTOMER", config.key))) {
      response.status(403).json(errors[403]);
      return;
    }

    response.locals.addressActor = { userId: session.userId, sessionId: session.id };
    next();
  });

  router.get("/", async (request, response) => {
    const query = pagination.safeParse(request.query);
    if (!query.success) {
      response.status(400).json(errors[400]);
      return;
    }
    response.json(await listAddresses(prisma, response.locals.addressActor.userId, query.data.page, query.data.limit));
  });

  function write(update: boolean): express.RequestHandler {
    return async (request, response) => {
      const address = addressSchema.safeParse(request.body);
      const key = z.string().trim().min(1).max(100).safeParse(request.get("Idempotency-Key"));
      const id = z.uuid().safeParse(request.params.id);
      if (!address.success || !key.success || (update && !id.success)) {
        response.status(400).json(errors[400]);
        return;
      }

      try {
        response.json(await saveAddress(prisma, response.locals.addressActor, key.data, address.data, id.data));
      } catch (error) {
        if (!(error instanceof AddressRequestError)) throw error;
        response.status(error.status).json(errors[error.status]);
      }
    };
  }

  const json = express.json({ limit: "8kb" });
  router.post("/", json, write(false));
  router.patch("/:id", json, write(true));

  router.delete("/:id", async (request, response) => {
    const id = z.uuid().safeParse(request.params.id);
    if (!id.success) {
      response.status(400).json(errors[400]);
      return;
    }
    try {
      await removeAddress(prisma, response.locals.addressActor, id.data);
      response.json({ message: "Request accepted" });
    } catch (error) {
      if (!(error instanceof AddressRequestError)) throw error;
      response.status(error.status).json(errors[error.status]);
    }
  });

  return router;
}
