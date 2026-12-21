import { setTimeout as delay } from "node:timers/promises";
import { loadCartInactivityPolicy } from "../config/cart-recovery.config.ts";
import { processInactiveCarts } from "../modules/cart/processors/abandoned-cart.processor.ts";
import { logger } from "../config/logger.config.ts";
import { createPrismaClient } from "../infrastructure/database/prisma.service.ts";
import { expireDueStockHolds } from "../modules/inventory/processors/stock-expiry.processor.ts";

const { DATABASE_URL } = process.env;
if (!DATABASE_URL) throw new Error("Set DATABASE_URL to run the stock expiry worker");

const inactivity = loadCartInactivityPolicy(process.env);
const prisma = createPrismaClient(DATABASE_URL);
const shutdown = new AbortController();
process.once("SIGTERM", () => shutdown.abort());
process.once("SIGINT", () => shutdown.abort());

try {
  while (!shutdown.signal.aborted) {
    try {
      const count = await expireDueStockHolds(prisma);
      if (count > 0) logger.info({ count }, "Unpaid stock holds expired");
    } catch {
      logger.error("Stock hold expiration failed");
    }
    if (inactivity) {
      try {
        const count = await processInactiveCarts(prisma, inactivity);
        if (count > 0) logger.info({ count }, "Inactive baskets detected");
      } catch {
        logger.error("Inactive basket detection failed");
      }
    }
    try {
      await delay(5_000, undefined, { signal: shutdown.signal });
    } catch (error) {
      if (!shutdown.signal.aborted) throw error;
    }
  }
} finally {
  await prisma.$disconnect();
}
