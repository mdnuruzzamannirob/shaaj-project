import express from "express";
import { handleRequestError } from "./common/middleware/error.middleware.ts";
import type { PrismaClient } from "./generated/prisma/client.ts";
import type { SendVerification } from "./modules/auth/services/email-verification.service.ts";
import { createAuthRouter } from "./modules/auth/auth.routes.ts";

export function createApp(prisma?: PrismaClient, sendVerification?: SendVerification): express.Express {
  const app = express();
  app.disable("x-powered-by");
  app.use("/api/v1/auth", createAuthRouter(prisma, sendVerification));
  app.use(handleRequestError);
  return app;
}
