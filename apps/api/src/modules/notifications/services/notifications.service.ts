import type { Prisma } from "../../../generated/prisma/client.ts";
import { insertNotification, readOrderNotificationTarget } from "../notifications.repository.ts";
import { notificationPreferences } from "./notification-preference.service.ts";
import { queueSmsNotification } from "./sms-notification.service.ts";

const messages = {
  "order.placed": "We received your SHAAJ order",
  "order.cancelled": "Your SHAAJ order was cancelled",
  "payment.verified": "Payment verified for your SHAAJ order",
  "shipment.dispatched": "A parcel was dispatched for your SHAAJ order",
  "order.delivered": "Your SHAAJ order was delivered",
  "shipment.rto": "A parcel is returning to SHAAJ for your order",
  "return.approved": "Your return request was approved for SHAAJ order",
  "return.rejected": "Your return request was declined for SHAAJ order",
  "return.received": "We received your return for SHAAJ order",
  "return.inspected": "We inspected your return for SHAAJ order",
  "exchange.reserved": "We reserved your replacement for SHAAJ order",
  "exchange.rejected": "Your replacement request was closed for SHAAJ order",
  "refund.verified": "We verified your refund for SHAAJ order",
  "exchange.dispatched": "Your SHAAJ replacement was dispatched for order",
  "exchange.delivered": "Your SHAAJ replacement was delivered for order",
} as const;

export async function queueOrderNotice(tx: Prisma.TransactionClient, event: keyof typeof messages, orderId: string, sourceId = orderId) {
  const order = await readOrderNotificationTarget(tx, orderId);
  const customer = order?.customer;
  if (!customer || customer.user.status !== "ACTIVE") return;
  const preferences = notificationPreferences(customer.preferences);
  const message = `${messages[event]} ${order.number.slice(0, 120)}.`;
  const key = `${event}:${sourceId}`;
  if (preferences.inAppEnabled) await insertNotification(tx, customer.userId, key, message, "in_app");
  if (customer.user.verifiedAt) {
    if (preferences.emailEnabled) await insertNotification(tx, customer.userId, key, message, "email");
    if (preferences.smsEnabled) await queueSmsNotification(tx, { userId: customer.userId, eventKey: key, message });
  }
}


export function retryNotification(attempts: number) {
  if (attempts >= 3) return { status: "failed" };
  return { status: "queued", nextAttemptAt: new Date(Date.now() + 30_000 * 2 ** (attempts - 1)) };
}
