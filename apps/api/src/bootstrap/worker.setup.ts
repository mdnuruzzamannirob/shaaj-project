import { setTimeout as delay } from "node:timers/promises";
import { loadCartInactivityPolicy } from "../config/cart-recovery.config.ts";
import { loadSmsProvider } from "../config/sms.config.ts";
import { processSmsNotifications } from "../modules/notifications/processors/sms.processor.ts";
import { processInactiveCarts } from "../modules/cart/processors/abandoned-cart.processor.ts";
import { logger } from "../config/logger.config.ts";
import { createPrismaClient } from "../infrastructure/database/prisma.service.ts";
import { expireDueStockHolds } from "../modules/inventory/processors/stock-expiry.processor.ts";

const { DATABASE_URL } = process.env;
if (!DATABASE_URL) throw new Error("Set DATABASE_URL to run the stock expiry worker");

const inactivity = loadCartInactivityPolicy(process.env);
const sms = loadSmsProvider(process.env);
const prisma = createPrismaClient(DATABASE_URL);
const shutdown = new AbortController();
process.once("SIGTERM", () => shutdown.abort());
process.once("SIGINT", () => shutdown.abort());

async function waitForNextRun() {
  try {
    await delay(5_000, undefined, { signal: shutdown.signal });
  } catch (error) {
    if (!shutdown.signal.aborted) throw error;
  }
}

const smsLoop = sms && (async () => {
  while (!shutdown.signal.aborted) {
    try {
      await processSmsNotifications(prisma, sms, 3);
    } catch {
      logger.error("SMS notification processing failed");
    }
    await waitForNextRun();
  }
})();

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
    await waitForNextRun();
  }
} finally {
  shutdown.abort();
  await smsLoop;
  await prisma.$disconnect();
}
