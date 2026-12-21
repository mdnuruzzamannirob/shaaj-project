import type { Prisma } from "../../../generated/prisma/client.ts";
import { insertNotification, readOrderNotificationTarget } from "../notifications.repository.ts";
import { notificationPreferences } from "./notification-preference.service.ts";
import { queueSmsNotification } from "./sms-notification.service.ts";

const messages = {
  "order.placed": "We received your SHAAJ order",
  "order.cancelled": "Your SHAAJ order was cancelled",
  "payment.verified": "Payment verified for your SHAAJ order",
  "shipment.dispatched": "A parcel was dispatched for your SHAAJ order",
  "shipment.rto": "A parcel is returning to SHAAJ for your order",
  "exchange.dispatched": "Your SHAAJ replacement was dispatched for order",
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
