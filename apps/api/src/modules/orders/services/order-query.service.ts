import type { SessionConfig } from "../../../config/jwt.config.ts";
import type { Prisma, PrismaClient } from "../../../generated/prisma/client.ts";
import { readAccessSession } from "../../auth/services/token.service.ts";
import { guestCookieName, guestProofHash, guestProofPattern } from "../../cart/cart-merge.service.ts";
import { inlineAddress } from "../../checkout/schemas/checkout-address.schema.ts";
import { paymentResponse } from "../../payments/dto/payment-response.dto.ts";
import { orderLines, orderSummary, orderTimeline } from "../mappers/order.mapper.ts";
import { findOwnedOrderReceipt, findStaffOrderDetail, listOrderHistoryRecords } from "../repositories/order-history.repository.ts";
import { guestReceiptCookie, verifyGuestReceipt } from "./guest-receipt.service.ts";

export async function readShopperOrderOwnership(
  prisma: PrismaClient, config: SessionConfig, id: string, cookies: Record<string, string | undefined>,
) {
  const ownership: Prisma.OrderWhereInput[] = [];
  const token = cookies.shaaj_customer_access;
  const session = token ? await readAccessSession(prisma, config.key, token, "CUSTOMER") : null;
  if (session) ownership.push({ customer: { userId: session.userId } });
  if (await verifyGuestReceipt(cookies[guestReceiptCookie], config, id)) {
    ownership.push({ guestHash: { not: null } });
  }
  const cartProof = cookies[guestCookieName];
  if (cartProof && guestProofPattern.test(cartProof)) {
    ownership.push({
      guestHash: guestProofHash(cartProof), scopedGuestReceipt: false,
      quote: { cart: { guestExpiresAt: { gt: new Date() } } },
    });
  }
  return ownership;
}

export async function listCustomerOrders(prisma: PrismaClient, customerId: string, page: number, limit: number) {
  const [orders, total] = await listOrderHistoryRecords(prisma, customerId, page, limit);
  return { items: orders.map(orderSummary), page, limit, total };
}

export async function readOrderReceipt(prisma: PrismaClient, id: string, ownership: Prisma.OrderWhereInput[]) {
  const order = await findOwnedOrderReceipt(prisma, id, ownership);
  if (!order) return null;
  return {
    legacyGuest: !order.scopedGuestReceipt && order.guestHash !== null,
    body: {
      ...orderSummary(order),
      lines: orderLines(order.lines),
      events: orderTimeline(order.events),
      payment: paymentResponse(order.payments[0]),
      tracking: order.shipments[0]?.tracking ?? null,
    },
  };
}

export async function readStaffOrderDetail(prisma: PrismaClient, id: string) {
  const order = await findStaffOrderDetail(prisma, id);
  if (!order) return null;
  return {
    ...orderSummary(order),
    address: inlineAddress.safeParse(order.address).data ?? null,
    lines: orderLines(order.lines),
    events: orderTimeline(order.events),
    payment: paymentResponse(order.payments[0]),
  };
}
