import type { Prisma, PrismaClient } from "../../../generated/prisma/client.ts";
import { inlineAddress } from "../../checkout/schemas/checkout-address.schema.ts";
import type { InvoiceResponse } from "../dto/order-response.dto.ts";
import { findOrderInvoice } from "../repositories/order-history.repository.ts";

const invoiceStatuses = ["confirmed", "packed", "dispatched", "delivered"];

function isSnapshotAmount(value: bigint | null): boolean {
  return value !== null && value >= 0n && value <= BigInt(Number.MAX_SAFE_INTEGER);
}

export async function readOrderInvoice(
  prisma: PrismaClient, id: string, access: "staff" | Prisma.OrderWhereInput[],
) {
  const order = await findOrderInvoice(prisma, id, invoiceStatuses, access);
  if (!order) return null;

  const { subtotal, discount, tax, shipping, total, lines } = order;
  const address = inlineAddress.safeParse(order.address);
  if (!address.success || !lines.length || lines.some(({ unitPrice }) => !isSnapshotAmount(unitPrice))
    || ![subtotal, discount, tax, shipping, total].every(isSnapshotAmount)) return null;

  const body: InvoiceResponse = {
    orderNumber: order.number,
    address: address.data,
    lines: lines.map(({ unitPrice, ...line }) => ({ ...line, unitPrice: Number(unitPrice) })),
    subtotal: Number(subtotal),
    discount: Number(discount),
    tax: Number(tax),
    fee: Number(shipping),
    total: Number(total),
  };
  return { body, legacyGuest: !order.scopedGuestReceipt && order.guestHash !== null };
}
