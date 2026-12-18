import express from "express";
import { rateLimit } from "express-rate-limit";
import type { PrismaClient } from "../../generated/prisma/client.ts";
import { registerCustomer } from "./auth.service.ts";
import { registerSchema } from "./schemas/register.schema.ts";

export function createAuthRouter(prisma?: PrismaClient): express.Router {
  const router = express.Router();

  router.post(
    "/register",
    rateLimit({
      windowMs: 60_000,
      limit: 10,
      standardHeaders: "draft-8",
      legacyHeaders: false,
      message: { error: { code: "RATE_LIMITED", message: "Retry later" } },
    }),
    express.json({ limit: "8kb" }),
    async (request, response) => {
      response.set("Cache-Control", "no-store");
      const registration = registerSchema.safeParse(request.body);
      if (!registration.success) {
        response.status(400).json({ error: { code: "INVALID_INPUT", message: "Check request fields" } });
        return;
      }

      if (!prisma) {
        response.status(503).json({ error: { code: "SERVICE_UNAVAILABLE", message: "Registration is unavailable" } });
        return;
      }

      await registerCustomer(prisma, registration.data);
      response.json({ message: "Request accepted" });
    },
  );

  return router;
}
