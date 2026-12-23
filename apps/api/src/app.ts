import express from "express";
import { setupSwagger } from "./bootstrap/swagger.setup.ts";
import { handleRequestError } from "./common/middleware/error.middleware.ts";
import { notFound } from "./common/middleware/not-found.middleware.ts";
import { requestId } from "./common/middleware/request-id.middleware.ts";
import { createRequestLogger } from "./common/middleware/request-logger.middleware.ts";
import type { CheckoutPolicy } from "./config/checkout.config.ts";
import type { SessionConfig } from "./config/jwt.config.ts";
import type { PrismaClient } from "./generated/prisma/client.ts";
import type { ImageStorage } from "./infrastructure/storage/interfaces/storage-provider.interface.ts";
import type { VerificationDelivery } from "./modules/auth/services/email-verification.service.ts";
import type { ReadinessConfig } from "./modules/health/health.routes.ts";
import type { PaymentGateways } from "./modules/payments/services/payments.service.ts";
import type { ShippingGateways } from "./modules/shipping/interfaces/shipping-provider.interface.ts";
import { mountRoutes } from "./routes/index.ts";

export function createApp(
  prisma?: PrismaClient,
  verificationDelivery?: VerificationDelivery,
  sessionConfig?: SessionConfig,
  readinessConfig?: ReadinessConfig,
  imageStorage?: ImageStorage,
  checkoutPolicy?: CheckoutPolicy,
  gateways?: PaymentGateways,
  shippingGateways?: ShippingGateways,
): express.Express {
  const app = express();
  app.disable("x-powered-by");
  app.use(requestId, createRequestLogger());
  setupSwagger(app);
  mountRoutes(
    app,
    prisma,
    verificationDelivery,
    sessionConfig,
    readinessConfig,
    imageStorage,
    checkoutPolicy,
    gateways,
    shippingGateways,
  );
  app.use(notFound);
  app.use(handleRequestError);
  return app;
}
