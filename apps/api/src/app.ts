import type { CheckoutPolicy } from "./config/checkout.config.ts";
import { createCustomerOrdersRouter } from "./modules/orders/customer-orders.routes.ts";
import { createOrdersRouter } from "./modules/orders/orders.routes.ts";
import { createCheckoutRouter } from "./modules/checkout/checkout.routes.ts";
import { createPurchaseReturnsRouter } from "./modules/purchase-returns/purchase-returns.routes.ts";
import { createFinanceRouter } from "./modules/finance/finance.routes.ts";
import { createShippingAdminRouter, createShippingMethodsRouter } from "./modules/shipping/shipping.routes.ts";
import { createCartRouter } from "./modules/cart/cart.routes.ts";
import { createQualityControlRouter } from "./modules/quality-control/quality-control.routes.ts";
import { createSupplierPayablesRouter } from "./modules/supplier-payables/supplier-payables.routes.ts";
import { createInventoryRouter, createMovementsRouter, createWarehousesRouter } from "./modules/inventory/admin-inventory.routes.ts";
import { createPurchasesRouter } from "./modules/purchases/purchases.routes.ts";
import { createSuppliersRouter } from "./modules/suppliers/suppliers.routes.ts";
import { createSearchRouter } from "./modules/search/search.routes.ts";
import { createCouponsRouter } from "./modules/coupons/coupons.routes.ts";
import { createLookbooksRouter } from "./modules/lookbooks/lookbooks.routes.ts";
import express from "express";
import { notFound } from "./common/middleware/not-found.middleware.ts";
import { requestId } from "./common/middleware/request-id.middleware.ts";
import { createRequestLogger } from "./common/middleware/request-logger.middleware.ts";
import { handleRequestError } from "./common/middleware/error.middleware.ts";
import type { ImageStorage } from "./infrastructure/storage/interfaces/storage-provider.interface.ts";
import { createMediaRouter } from "./modules/media/media.routes.ts";
import type { PrismaClient } from "./generated/prisma/client.ts";
import { createAddressesRouter } from "./modules/addresses/addresses.routes.ts";
import { createAuditRouter } from "./modules/audit/audit.routes.ts";
import type { VerificationDelivery } from "./modules/auth/services/email-verification.service.ts";
import { createAuthRouter } from "./modules/auth/auth.routes.ts";
import { createSessionRouter, type SessionConfig } from "./modules/auth/session.routes.ts";
import { listBackupRuns } from "./modules/health/admin-backup-runs.controller.ts";
import { requireStaffPermission } from "./common/middleware/permissions.middleware.ts";
import { createHealthRouter, type ReadinessConfig } from "./modules/health/health.routes.ts";
import { createLocationsRouter } from "./modules/locations/locations.routes.ts";
import { createPermissionsRouter } from "./modules/permissions/permissions.routes.ts";
import { createAdminCollectionsRouter } from "./modules/collections/admin-collections.routes.ts";
import { createCollectionsRouter } from "./modules/collections/collections.routes.ts";
import { createCustomersRouter } from "./modules/customers/customers.routes.ts";
import { createWishlistRouter } from "./modules/wishlist/wishlist.routes.ts";
import { createProductsRouter } from "./modules/products/products.routes.ts";
import { createAdminBannersRouter, createBannersRouter } from "./modules/banners/banners.routes.ts";
import { createCatalogRouter } from "./modules/products/admin-products.routes.ts";
import { createPricingRouter } from "./modules/pricing/pricing.routes.ts";
import { createPrivacyRouter } from "./modules/privacy/privacy.routes.ts";
import { createRolesRouter } from "./modules/roles/roles.routes.ts";
import { createAdminSettingsRouter } from "./modules/settings/admin-settings.routes.ts";
import { createSettingsRouter } from "./modules/settings/settings.routes.ts";
import { createAdminSizeGuidesRouter, createSizeGuidesRouter } from "./modules/size-guides/size-guides.routes.ts";
import { createVariantCatalogRouter } from "./modules/variants/variants.routes.ts";
import { createStaffRouter } from "./modules/users/admin-users.routes.ts";

export function createApp(
  prisma?: PrismaClient,
  verificationDelivery?: VerificationDelivery,
  sessionConfig?: SessionConfig,
  readinessConfig?: ReadinessConfig,
  imageStorage?: ImageStorage,
  checkoutPolicy?: CheckoutPolicy,
): express.Express {
  const app = express();
  app.disable("x-powered-by");
  app.use(requestId, createRequestLogger());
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
    app.use("/api/v1/admin/finance", createFinanceRouter(prisma, sessionConfig));
    app.options(
      [
        "/api/v1/admin/zones", "/api/v1/admin/zones/:id", "/api/v1/admin/shipping-methods", "/api/v1/admin/shipping-methods/:id",
        "/api/v1/admin/purchase-returns", "/api/v1/admin/purchase-returns/:id/actions",
        "/api/v1/admin/quality-control/inspections", "/api/v1/admin/quality-control/inspections/:id/complete",
        "/api/v1/admin/quality-control/inspections/:id/cancel",
        "/api/v1/admin/inventory/damaged-stock/actions",
        "/api/v1/admin/inventory/adjustments", "/api/v1/admin/inventory/transfers",
        "/api/v1/admin/inventory", "/api/v1/admin/inventory/:id", "/api/v1/admin/warehouses", "/api/v1/admin/warehouses/:id",
        "/api/v1/admin/purchases", "/api/v1/admin/purchases/:id", "/api/v1/admin/purchases/:id/confirm", "/api/v1/admin/purchases/:id/receipts",
        "/api/v1/admin/supplier-payables/invoices", "/api/v1/admin/supplier-payables/payments",
        "/api/v1/admin/suppliers", "/api/v1/admin/suppliers/:id",
        "/api/v1/admin/roles", "/api/v1/admin/roles/:id", "/api/v1/admin/users/:id",
        "/api/v1/admin/settings", "/api/v1/admin/settings/:id",
        "/api/v1/admin/size-guides", "/api/v1/admin/size-guides/:id",
        "/api/v1/admin/coupons", "/api/v1/admin/coupons/:id",
        "/api/v1/admin/pricing", "/api/v1/admin/pricing/:id",
        "/api/v1/admin/lookbooks", "/api/v1/admin/lookbooks/:id",
        "/api/v1/admin/banners", "/api/v1/admin/banners/:id",
        "/api/v1/admin/media", "/api/v1/admin/media/:id",
        "/api/v1/admin/collections", "/api/v1/admin/collections/:id",
        "/api/v1/admin/attributes", "/api/v1/admin/attributes/:id", "/api/v1/admin/variants", "/api/v1/admin/variants/:id",
        "/api/v1/admin/categories", "/api/v1/admin/categories/:id", "/api/v1/admin/products", "/api/v1/admin/products/:id",
      ],
      (request, response) => {
        const origin = request.get("origin");
        if (!origin || sessionConfig.origins.get(origin) !== "STAFF") {
          response.sendStatus(403);
          return;
        }
        response.vary("Origin");
        response.set("Access-Control-Allow-Origin", origin);
        response.set("Access-Control-Allow-Credentials", "true");
        response.set("Access-Control-Allow-Methods", "GET, POST, PATCH");
        response.set("Access-Control-Allow-Headers", "Content-Type, X-CSRF-Token, Idempotency-Key");
        response.sendStatus(204);
      },
    );
    app.use("/api/v1/auth", createSessionRouter(prisma, sessionConfig));
    app.use("/api/v1/admin/purchase-returns", createPurchaseReturnsRouter(prisma, sessionConfig));
    app.use("/api/v1/admin/quality-control/inspections", createQualityControlRouter(prisma, sessionConfig));
    app.use("/api/v1/admin/movements", createMovementsRouter(prisma, sessionConfig));
    app.use("/api/v1/admin/inventory", createInventoryRouter(prisma, sessionConfig));
    app.use("/api/v1/admin/zones", createShippingAdminRouter(prisma, sessionConfig, "zones"));
    app.use("/api/v1/admin/shipping-methods", createShippingAdminRouter(prisma, sessionConfig, "shipping-methods"));
    app.use("/api/v1/admin/warehouses", createWarehousesRouter(prisma, sessionConfig));
    app.use("/api/v1/admin/purchases", createPurchasesRouter(prisma, sessionConfig));
    app.use("/api/v1/admin/supplier-payables", createSupplierPayablesRouter(prisma, sessionConfig));
    app.use("/api/v1/admin/suppliers", createSuppliersRouter(prisma, sessionConfig));
    app.use("/api/v1/admin/roles", createRolesRouter(prisma, sessionConfig));
    app.use("/api/v1/admin", createCatalogRouter(prisma, sessionConfig));
    app.use("/api/v1/admin", createVariantCatalogRouter(prisma, sessionConfig));
    app.use("/api/v1/admin/permissions", createPermissionsRouter(prisma, sessionConfig));
    app.use("/api/v1/admin/users", createStaffRouter(prisma, sessionConfig));
    app.use("/api/v1/admin/settings", createAdminSettingsRouter(prisma, sessionConfig));
    app.use("/api/v1/admin/size-guides", createAdminSizeGuidesRouter(prisma, sessionConfig));
    app.use("/api/v1/admin/coupons", createCouponsRouter(prisma, sessionConfig));
    app.use("/api/v1/admin/pricing", createPricingRouter(prisma, sessionConfig));
    app.use("/api/v1/admin/lookbooks", createLookbooksRouter(prisma, imageStorage, sessionConfig));
    app.use("/api/v1/admin/banners", createAdminBannersRouter(prisma, sessionConfig, imageStorage));
    app.use("/api/v1/admin/media", createMediaRouter(prisma, sessionConfig, imageStorage));
    app.use("/api/v1/admin/collections", createAdminCollectionsRouter(prisma, sessionConfig));
    app.use("/api/v1/admin/audit", createAuditRouter(prisma, sessionConfig));
    app.use("/api/v1/me/privacy", createPrivacyRouter(prisma, sessionConfig));
    app.use("/api/v1/me/addresses", createAddressesRouter(prisma, sessionConfig));
    app.use("/api/v1/me/wishlist", createWishlistRouter(prisma, sessionConfig));
    app.use("/api/v1/me/orders", createCustomerOrdersRouter(prisma, sessionConfig));
    app.use("/api/v1/me", createCustomersRouter(prisma, sessionConfig));
    app.get(
      "/api/v1/admin/backup-runs",
      requireStaffPermission(prisma, sessionConfig, "backup.read"),
      listBackupRuns(prisma),
    );
  }
  app.use("/api/v1/auth", createAuthRouter(prisma, verificationDelivery));
  app.use(notFound);
  app.use(handleRequestError);
  return app;
}
