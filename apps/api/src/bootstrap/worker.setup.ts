import { processDataRetention } from "../modules/privacy/processors/data-retention.processor.ts";
import { loadRetentionPolicy, retentionIntervalMs } from "../modules/privacy/policies/data-retention.policy.ts";
import { processCartReminder } from "../modules/cart/services/cart-reminder.service.ts";
import { setTimeout as delay } from "node:timers/promises";
import { loadCartReminderOrigin, loadCartInactivityPolicy } from "../config/cart-recovery.config.ts";
import { loadSmsProvider } from "../config/sms.config.ts";
import { createOrderNoticeMailer } from "../infrastructure/mail/mail.service.ts";
import { processEmailNotifications } from "../modules/notifications/processors/email.processor.ts";
import { processSmsNotifications } from "../modules/notifications/processors/sms.processor.ts";
import { processInactiveCarts } from "../modules/cart/processors/abandoned-cart.processor.ts";
import { logger } from "../config/logger.config.ts";
import { createPrismaClient } from "../infrastructure/database/prisma.service.ts";
import { processDueCodStatements } from "../modules/payments/processors/cod-settlement-reconciliation.processor.ts";
import { expireDueStockHolds } from "../modules/inventory/processors/stock-expiry.processor.ts";

const { DATABASE_URL } = process.env;
if (!DATABASE_URL) throw new Error("Set DATABASE_URL to run the stock expiry worker");

const retention = loadRetentionPolicy(process.env);
const inactivity = loadCartInactivityPolicy(process.env);
const sms = loadSmsProvider(process.env);
const reminderOrigin = loadCartReminderOrigin(process.env);
const { SMTP_URL, MAIL_FROM } = process.env;
const sendOrderEmail = SMTP_URL && MAIL_FROM ? createOrderNoticeMailer(SMTP_URL, MAIL_FROM) : undefined;
const prisma = createPrismaClient(DATABASE_URL);
const shutdown = new AbortController();
process.once("SIGTERM", () => shutdown.abort());
process.once("SIGINT", () => shutdown.abort());

async function waitForNextRun(interval = 5_000) {
  try {
    await delay(interval, undefined, { signal: shutdown.signal });
  } catch (error) {
    if (!shutdown.signal.aborted) throw error;
  }
}

async function runPollingLoop(process: () => Promise<unknown>, failure: string, interval?: number) {
  while (!shutdown.signal.aborted) {
    try {
      await process();
    } catch {
      logger.error(failure);
    }
    await waitForNextRun(interval);
  }
}

const smsLoop = sms && runPollingLoop(() => processSmsNotifications(prisma, sms, 3), "SMS notification processing failed");
const emailLoop = sendOrderEmail && runPollingLoop(() => processEmailNotifications(prisma, sendOrderEmail), "Email notification processing failed");

const sendReminderEmail = SMTP_URL && MAIL_FROM && reminderOrigin
  ? createOrderNoticeMailer(SMTP_URL, MAIL_FROM, "SHAAJ cart reminder")
  : undefined;
const cartReminderLoop = sendReminderEmail && reminderOrigin
  && runPollingLoop(() => processCartReminder(prisma, reminderOrigin, sendReminderEmail), "Cart recovery reminder processing failed");

const codReconciliationLoop = process.env.COD_RECONCILIATION_ENABLED === "true"
  && runPollingLoop(() => processDueCodStatements(prisma), "COD reconciliation failed");

const retentionLoop = retention && runPollingLoop(async () => {
  const counts = await processDataRetention(prisma, retention);
  if (counts) logger.info({ mode: retention.mode, counts }, "Privacy retention sweep");
}, "Privacy retention sweep failed", retentionIntervalMs);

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
  await Promise.all([smsLoop, emailLoop, codReconciliationLoop, cartReminderLoop, retentionLoop]);
  await prisma.$disconnect();
}
