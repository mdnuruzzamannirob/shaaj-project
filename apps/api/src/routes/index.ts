import express from "express";
import type { ShippingGateways } from "../modules/shipping/interfaces/shipping-provider.interface.ts";
import { publicReadCors } from "../bootstrap/cors.setup.ts";
import type { CheckoutPolicy } from "../config/checkout.config.ts";
import type { SessionConfig } from "../config/jwt.config.ts";
import type { PrismaClient } from "../generated/prisma/client.ts";
import type { ImageStorage } from "../infrastructure/storage/interfaces/storage-provider.interface.ts";
import { createVisitsRouter } from "../modules/analytics/analytics.routes.ts";
import { createAddressesRouter } from "../modules/addresses/addresses.routes.ts";
import { createAuthRouter } from "../modules/auth/auth.routes.ts";
import type { VerificationDelivery } from "../modules/auth/services/email-verification.service.ts";
import { createSessionRouter } from "../modules/auth/session.routes.ts";
import { createBannersRouter } from "../modules/banners/banners.routes.ts";
import { createCartRouter } from "../modules/cart/cart.routes.ts";
import { createCheckoutRouter } from "../modules/checkout/checkout.routes.ts";
import { createCollectionsRouter } from "../modules/collections/collections.routes.ts";
import { createCustomersRouter } from "../modules/customers/customers.routes.ts";
import { createExchangesRouter, createExchangeTrackingRouter } from "../modules/exchanges/exchanges.routes.ts";
import { createHealthRouter, type ReadinessConfig } from "../modules/health/health.routes.ts";
import { createLocationsRouter } from "../modules/locations/locations.routes.ts";
import { createLookbooksRouter } from "../modules/lookbooks/lookbooks.routes.ts";
import { createCustomerNotificationsRouter, createNotificationPreferencesRouter } from "../modules/notifications/notifications.routes.ts";
import { createCustomerOrdersRouter } from "../modules/orders/customer-orders.routes.ts";
import { createOrdersRouter } from "../modules/orders/orders.routes.ts";
import { createPaymentWebhooksRouter } from "../modules/payments/payment-webhooks.routes.ts";
import { createPaymentsRouter } from "../modules/payments/payments.routes.ts";
import type { PaymentGateways } from "../modules/payments/services/payments.service.ts";
import { createPrivacyRouter } from "../modules/privacy/privacy.routes.ts";
import { createReturnsRouter } from "../modules/returns/returns.routes.ts";
import { createSupportRouter } from "../modules/support/support.routes.ts";
import { createOwnReviewsRouter, createPublicReviewsRouter, createReviewsRouter } from "../modules/reviews/reviews.routes.ts";
import { createCustomerRefundsRouter, createRefundsRouter } from "../modules/refunds/refunds.routes.ts";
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
  gateways: PaymentGateways = {},
  shippingGateways: ShippingGateways = {},
): void {
  app.use("/api/v1/health", createHealthRouter(readinessConfig));
  if (prisma && (gateways.bkash || gateways.sslcommerz)) {
    app.use("/api/v1/payments", createPaymentWebhooksRouter(prisma, gateways));
  }
  if (prisma) {
    const browser = publicReadCors(sessionConfig);
    app.use("/api/v1/reviews", createPublicReviewsRouter(prisma, sessionConfig));
    app.use("/api/v1/shipping-methods", browser, createShippingMethodsRouter(prisma));
    app.use("/api/v1/settings", browser, createSettingsRouter(prisma));
    app.use("/api/v1/locations", browser, createLocationsRouter(prisma));
    app.use("/api/v1/size-guides", browser, createSizeGuidesRouter(prisma));
    app.use("/api/v1/collections", browser, createCollectionsRouter(prisma));
    app.use("/api/v1/products", browser, createProductsRouter(prisma, imageStorage));
    app.use("/api/v1/search", browser, createSearchRouter(prisma));
    app.use("/api/v1/banners", browser, createBannersRouter(prisma, imageStorage));
    app.use("/api/v1/lookbooks", browser, createLookbooksRouter(prisma, imageStorage));
  }
  if (prisma && sessionConfig) {
    app.use("/api/v1/visits", createVisitsRouter(prisma, sessionConfig));
    app.use("/api/v1/cart", createCartRouter(prisma, sessionConfig));
    app.use("/api/v1/checkout", createCheckoutRouter(prisma, sessionConfig, checkoutPolicy));
    app.use("/api/v1/orders", createOrdersRouter(prisma, sessionConfig, checkoutPolicy));
    app.use("/api/v1/returns", createReturnsRouter(prisma, sessionConfig));
    app.use("/api/v1/me/support/tickets", createSupportRouter(prisma, sessionConfig));
    app.use("/api/v1/reviews", createReviewsRouter(prisma, sessionConfig));
    app.use("/api/v1/me/reviews", createOwnReviewsRouter(prisma, sessionConfig));
    app.use("/api/v1/refunds", createRefundsRouter(prisma, sessionConfig));
    app.use("/api/v1/me/refunds", createCustomerRefundsRouter(prisma, sessionConfig));
    app.use("/api/v1/exchanges", createExchangesRouter(prisma, sessionConfig));
    app.use("/api/v1/me/exchanges", createExchangeTrackingRouter(prisma, sessionConfig));
    app.use("/api/v1/payments", createPaymentsRouter(prisma, sessionConfig, gateways));
    mountAdminRoutes(app, prisma, sessionConfig, imageStorage, shippingGateways);
    app.use("/api/v1/auth", createSessionRouter(prisma, sessionConfig));
    app.use("/api/v1/me/privacy", createPrivacyRouter(prisma, sessionConfig));
    app.use("/api/v1/me/preferences", createNotificationPreferencesRouter(prisma, sessionConfig));
    app.use("/api/v1/me/notifications", createCustomerNotificationsRouter(prisma, sessionConfig));
    app.use("/api/v1/me/addresses", createAddressesRouter(prisma, sessionConfig));
    app.use("/api/v1/me/wishlist", createWishlistRouter(prisma, sessionConfig));
    app.use("/api/v1/me/orders", createCustomerOrdersRouter(prisma, sessionConfig));
    app.use("/api/v1/me", createCustomersRouter(prisma, sessionConfig));
  }
  app.use("/api/v1/auth", createAuthRouter(prisma, verificationDelivery, sessionConfig));
}
