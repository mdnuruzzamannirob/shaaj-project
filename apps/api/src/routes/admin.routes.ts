import express from "express";
import type { ShippingGateways } from "../modules/shipping/interfaces/shipping-provider.interface.ts";
import { requireStaffPermission } from "../common/middleware/permissions.middleware.ts";
import type { PrismaClient } from "../generated/prisma/client.ts";
import type { ImageStorage } from "../infrastructure/storage/interfaces/storage-provider.interface.ts";
import { createAttributesRouter } from "../modules/attributes/attributes.routes.ts";
import { createAuditRouter } from "../modules/audit/audit.routes.ts";
import type { SessionConfig } from "../config/jwt.config.ts";
import { createAdminBannersRouter } from "../modules/banners/admin-banners.routes.ts";
import { createAdminCategoriesRouter } from "../modules/categories/admin-categories.routes.ts";
import { createAdminCollectionsRouter } from "../modules/collections/admin-collections.routes.ts";
import { createAdminCouponsRouter } from "../modules/coupons/admin-coupons.routes.ts";
import { createFraudPreventionRouter } from "../modules/fraud-prevention/fraud-prevention.routes.ts";
import { createAdminCartRouter } from "../modules/cart/admin-cart.routes.ts";
import { createFinanceRouter } from "../modules/finance/finance.routes.ts";
import { createExpensesRouter } from "../modules/expenses/expenses.routes.ts";
import { listBackupRuns } from "../modules/health/admin-backup-runs.controller.ts";
import { createInventoryRouter, createMovementsRouter, createWarehousesRouter } from "../modules/inventory/admin-inventory.routes.ts";
import { createAdminLookbooksRouter } from "../modules/lookbooks/admin-lookbooks.routes.ts";
import { createMediaRouter } from "../modules/media/media.routes.ts";
import { createAdminOrdersRouter } from "../modules/orders/admin-orders.routes.ts";
import { createAdminPaymentsRouter } from "../modules/payments/admin-payments.routes.ts";
import { createPermissionsRouter } from "../modules/permissions/permissions.routes.ts";
import { createPricingRouter } from "../modules/pricing/pricing.routes.ts";
import { createCatalogRouter } from "../modules/products/admin-products.routes.ts";
import { createPurchaseReturnsRouter } from "../modules/purchase-returns/purchase-returns.routes.ts";
import { createAdminReturnsRouter } from "../modules/returns/admin-returns.routes.ts";
import { createAdminReviewsRouter } from "../modules/reviews/admin-reviews.routes.ts";
import { createAnalyticsRouter } from "../modules/analytics/analytics.routes.ts";
import { createAdminRefundsRouter } from "../modules/refunds/refunds.routes.ts";
import { createAdminExchangesRouter } from "../modules/exchanges/admin-exchanges.routes.ts";
import { createPurchasesRouter } from "../modules/purchases/purchases.routes.ts";
import { createQualityControlRouter } from "../modules/quality-control/quality-control.routes.ts";
import { createRolesRouter } from "../modules/roles/roles.routes.ts";
import { createAdminSettingsRouter } from "../modules/settings/admin-settings.routes.ts";
import { createShipmentsRouter, createShippingAdminRouter } from "../modules/shipping/admin-shipping.routes.ts";
import { createAdminSizeGuidesRouter } from "../modules/size-guides/admin-size-guides.routes.ts";
import { createSupplierPayablesRouter } from "../modules/supplier-payables/supplier-payables.routes.ts";
import { createSuppliersRouter } from "../modules/suppliers/suppliers.routes.ts";
import { createAdminPrivacyRouter } from "../modules/privacy/admin-privacy.routes.ts";
import { createAdminSupportRouter } from "../modules/support/admin-support.routes.ts";
import { createStaffRouter } from "../modules/users/admin-users.routes.ts";
import { createVariantsRouter } from "../modules/variants/variants.routes.ts";

export function mountAdminRoutes(
  app: express.Express,
  prisma: PrismaClient,
  sessionConfig: SessionConfig,
  imageStorage?: ImageStorage,
  shippingGateways: ShippingGateways = {},
): void {
  app.use("/api/v1/admin/finance", createFinanceRouter(prisma, sessionConfig));
  app.use("/api/v1/admin/privacy-requests", createAdminPrivacyRouter(prisma, sessionConfig));
  app.use("/api/v1/admin/support/tickets", createAdminSupportRouter(prisma, sessionConfig));
  app.use("/api/v1/admin/reports", createAnalyticsRouter(prisma, sessionConfig));
  app.use("/api/v1/admin/shipments", createShipmentsRouter(prisma, sessionConfig, shippingGateways));
  app.use("/api/v1/admin/orders", createAdminOrdersRouter(prisma, sessionConfig));
  app.options(
    [
      "/api/v1/admin/orders/:id/actions", "/api/v1/admin/abandoned-carts/:id/remind",
      "/api/v1/admin/support/tickets/:id/messages", "/api/v1/admin/support/tickets/:id",
      "/api/v1/admin/privacy-requests/:id/actions",
      "/api/v1/admin/shipments", "/api/v1/admin/shipments/:id/actions", "/api/v1/admin/shipments/:id/sync",
      "/api/v1/admin/payments/:id/settlements", "/api/v1/admin/cod-settlements", "/api/v1/admin/cod-settlements/:id/reconcile",
      "/api/v1/admin/expenses", "/api/v1/admin/expenses/:id", "/api/v1/admin/expenses/:id/actions", "/api/v1/admin/expense-categories", "/api/v1/admin/expense-categories/:id",
      "/api/v1/admin/risk-reviews/:id/actions",
      "/api/v1/admin/refunds",
      "/api/v1/admin/risk-rules", "/api/v1/admin/risk-rules/:id",
      "/api/v1/admin/zones", "/api/v1/admin/zones/:id", "/api/v1/admin/shipping-methods", "/api/v1/admin/shipping-methods/:id",
      "/api/v1/admin/returns", "/api/v1/admin/returns/:id/actions",
      "/api/v1/admin/refunds/:id/actions",
      "/api/v1/admin/reviews/:id/actions",
      "/api/v1/admin/exchanges/:id/actions",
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
  app.use("/api/v1/admin", createAdminCartRouter(prisma, sessionConfig));
  app.use("/api/v1/admin", createFraudPreventionRouter(prisma, sessionConfig));
  app.use("/api/v1/admin", createAdminPaymentsRouter(prisma, sessionConfig));
  app.use("/api/v1/admin", createExpensesRouter(prisma, sessionConfig));
  app.use("/api/v1/admin/returns", createAdminReturnsRouter(prisma, sessionConfig));
  app.use("/api/v1/admin/reviews", createAdminReviewsRouter(prisma, sessionConfig));
  app.use("/api/v1/admin/refunds", createAdminRefundsRouter(prisma, sessionConfig));
  app.use("/api/v1/admin/exchanges", createAdminExchangesRouter(prisma, sessionConfig));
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
  app.use("/api/v1/admin", createAdminCategoriesRouter(prisma, sessionConfig));
  app.use("/api/v1/admin", createAttributesRouter(prisma, sessionConfig));
  app.use("/api/v1/admin", createVariantsRouter(prisma, sessionConfig));
  app.use("/api/v1/admin/permissions", createPermissionsRouter(prisma, sessionConfig));
  app.use("/api/v1/admin/users", createStaffRouter(prisma, sessionConfig));
  app.use("/api/v1/admin/settings", createAdminSettingsRouter(prisma, sessionConfig));
  app.use("/api/v1/admin/size-guides", createAdminSizeGuidesRouter(prisma, sessionConfig));
  app.use("/api/v1/admin/coupons", createAdminCouponsRouter(prisma, sessionConfig));
  app.use("/api/v1/admin/pricing", createPricingRouter(prisma, sessionConfig));
  app.use("/api/v1/admin/lookbooks", createAdminLookbooksRouter(prisma, imageStorage, sessionConfig));
  app.use("/api/v1/admin/banners", createAdminBannersRouter(prisma, sessionConfig, imageStorage));
  app.use("/api/v1/admin/media", createMediaRouter(prisma, sessionConfig, imageStorage));
  app.use("/api/v1/admin/collections", createAdminCollectionsRouter(prisma, sessionConfig));
  app.use("/api/v1/admin/audit", createAuditRouter(prisma, sessionConfig));
  app.get(
    "/api/v1/admin/backup-runs",
    requireStaffPermission(prisma, sessionConfig, "backup.read"),
    listBackupRuns(prisma),
  );
}
