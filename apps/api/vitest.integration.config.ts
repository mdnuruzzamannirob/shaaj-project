import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    // Suites share one database; risk-rule activation changes order placement globally.
    fileParallelism: false,
    include: [
      "test/integration/database.integration-spec.ts",
      "test/integration/redis.integration-spec.ts",
      "test/integration/registration.integration-spec.ts",
      "test/integration/email-verification.integration-spec.ts",
      "test/integration/session.integration-spec.ts",
      "test/integration/session-http.integration-spec.ts",
      "test/integration/health.integration-spec.ts",
      "test/integration/mail.integration-spec.ts",
      "test/integration/locations.integration-spec.ts",
      "test/integration/stock-reservation.integration-spec.ts",
      "test/integration/bkash-checkout.integration-spec.ts",
      "test/integration/payment-webhook.integration-spec.ts",
      "test/integration/online-settlement.integration-spec.ts",
      "test/integration/cod-reconciliation.integration-spec.ts",
      "test/integration/expenses.integration-spec.ts",
      "test/integration/support.integration-spec.ts",
      "test/integration/privacy-export.integration-spec.ts",
      "test/integration/data-retention.integration-spec.ts",
      "test/integration/fraud-prevention.integration-spec.ts",
      "test/integration/risk-review.integration-spec.ts",
      "test/integration/abandoned-cart.integration-spec.ts",
      "test/integration/shipment-handover.integration-spec.ts",
      "test/integration/return-eligibility.integration-spec.ts",
      "test/integration/verified-review.integration-spec.ts",
      "test/integration/notification-preferences.integration-spec.ts",
      "test/integration/net-receipts.integration-spec.ts",
      "test/integration/pathao-booking.integration-spec.ts",
      "test/integration/sslcommerz-checkout.integration-spec.ts",
      "test/integration/inventory-valuation.integration-spec.ts",
    ],
  },
});
