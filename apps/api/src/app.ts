import express from "express";
import { handleRequestError } from "./common/middleware/error.middleware.ts";
import type { PrismaClient } from "./generated/prisma/client.ts";
import type { SendVerification } from "./modules/auth/services/email-verification.service.ts";
import { createAuthRouter } from "./modules/auth/auth.routes.ts";
import { createSessionRouter, type SessionConfig } from "./modules/auth/session.routes.ts";

export function createApp(prisma?: PrismaClient, sendVerification?: SendVerification, sessionConfig?: SessionConfig): express.Express {
  const app = express();
  app.disable("x-powered-by");
  if (prisma && sessionConfig) app.use("/api/v1/auth", createSessionRouter(prisma, sessionConfig));
  app.use("/api/v1/auth", createAuthRouter(prisma, sendVerification));
  app.use(handleRequestError);
  return app;
}
