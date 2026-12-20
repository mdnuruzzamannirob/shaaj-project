import express from "express";
import type { CheckoutPolicy } from "../config/checkout.config.ts";
import type { PrismaClient } from "../generated/prisma/client.ts";
import type { ImageStorage } from "../infrastructure/storage/interfaces/storage-provider.interface.ts";
import { createAddressesRouter } from "../modules/addresses/addresses.routes.ts";
import { createAuthRouter } from "../modules/auth/auth.routes.ts";
import type { VerificationDelivery } from "../modules/auth/services/email-verification.service.ts";
import { createSessionRouter, type SessionConfig } from "../modules/auth/session.routes.ts";
import { createBannersRouter } from "../modules/banners/banners.routes.ts";
import { createCartRouter } from "../modules/cart/cart.routes.ts";
import { createCheckoutRouter } from "../modules/checkout/checkout.routes.ts";
import { createCollectionsRouter } from "../modules/collections/collections.routes.ts";
import { createCustomersRouter } from "../modules/customers/customers.routes.ts";
import { createHealthRouter, type ReadinessConfig } from "../modules/health/health.routes.ts";
import { createLocationsRouter } from "../modules/locations/locations.routes.ts";
import { createLookbooksRouter } from "../modules/lookbooks/lookbooks.routes.ts";
import { createCustomerOrdersRouter } from "../modules/orders/customer-orders.routes.ts";
import { createOrdersRouter } from "../modules/orders/orders.routes.ts";
import { createPrivacyRouter } from "../modules/privacy/privacy.routes.ts";
import { createProductsRouter } from "../modules/products/products.routes.ts";
import { createSearchRouter } from "../modules/search/search.routes.ts";
import { createSettingsRouter } from "../modules/settings/settings.routes.ts";
import { createShippingMethodsRouter } from "../modules/shipping/shipping.routes.ts";
import { createSizeGuidesRouter } from "../modules/size-guides/size-guides.routes.ts";
import { createWishlistRouter } from "../modules/wishlist/wishlist.routes.ts";
import { mountAdminRoutes } from "./admin.routes.ts";

export function mountRoutes(
  app: express.Express,
  prisma?: PrismaClient,
  verificationDelivery?: VerificationDelivery,
  sessionConfig?: SessionConfig,
  readinessConfig?: ReadinessConfig,
  imageStorage?: ImageStorage,
  checkoutPolicy?: CheckoutPolicy,
): void {
  app.use("/api/v1/health", createHealthRouter(readinessConfig));
  if (prisma) {
    app.use("/api/v1/shipping-methods", createShippingMethodsRouter(prisma));
    app.use("/api/v1/settings", createSettingsRouter(prisma));
    app.use("/api/v1/locations", createLocationsRouter(prisma));
    app.use("/api/v1/size-guides", createSizeGuidesRouter(prisma));
    app.use("/api/v1/collections", createCollectionsRouter(prisma));
    app.use("/api/v1/products", createProductsRouter(prisma, imageStorage));
    app.use("/api/v1/search", createSearchRouter(prisma));
    app.use("/api/v1/banners", createBannersRouter(prisma, imageStorage));
    app.use("/api/v1/lookbooks", createLookbooksRouter(prisma, imageStorage));
  }
  if (prisma && sessionConfig) {
    app.use("/api/v1/cart", createCartRouter(prisma, sessionConfig));
    app.use("/api/v1/checkout", createCheckoutRouter(prisma, sessionConfig, checkoutPolicy));
    app.use("/api/v1/orders", createOrdersRouter(prisma, sessionConfig, checkoutPolicy));
    mountAdminRoutes(app, prisma, sessionConfig, imageStorage);
    app.use("/api/v1/auth", createSessionRouter(prisma, sessionConfig));
    app.use("/api/v1/me/privacy", createPrivacyRouter(prisma, sessionConfig));
    app.use("/api/v1/me/addresses", createAddressesRouter(prisma, sessionConfig));
    app.use("/api/v1/me/wishlist", createWishlistRouter(prisma, sessionConfig));
    app.use("/api/v1/me/orders", createCustomerOrdersRouter(prisma, sessionConfig));
    app.use("/api/v1/me", createCustomersRouter(prisma, sessionConfig));
  }
  app.use("/api/v1/auth", createAuthRouter(prisma, verificationDelivery));
}
