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

const inactivity = loadCartInactivityPolicy(process.env);
const sms = loadSmsProvider(process.env);
const reminderOrigin = loadCartReminderOrigin(process.env);
const { SMTP_URL, MAIL_FROM } = process.env;
const sendOrderEmail = SMTP_URL && MAIL_FROM ? createOrderNoticeMailer(SMTP_URL, MAIL_FROM) : undefined;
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

async function runPollingLoop(process: () => Promise<unknown>, failure: string) {
  while (!shutdown.signal.aborted) {
    try {
      await process();
    } catch {
      logger.error(failure);
    }
    await waitForNextRun();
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
  await Promise.all([smsLoop, emailLoop, codReconciliationLoop, cartReminderLoop]);
  await prisma.$disconnect();
}
