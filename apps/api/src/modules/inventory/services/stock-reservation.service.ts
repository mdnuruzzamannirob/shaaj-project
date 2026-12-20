import { z } from "zod";
import { Prisma } from "../../../generated/prisma/client.ts";
import { findOrderReservationLines, lockOrderForReservation, lockReservationWarehouses, lockSellableBalances, persistStockHold, type Allocation } from "../repositories/stock-reservation.repository.ts";

const holdSeconds = z.int().min(1).max(2_147_483_647);
const environmentHoldSeconds = z.string().regex(/^\d+$/).transform(Number).pipe(holdSeconds);

export function readStockHoldSeconds(value: string | undefined): number {
  const parsed = environmentHoldSeconds.safeParse(value);
  if (!parsed.success) throw new Error("Set STOCK_HOLD_SECONDS to a positive integer");
  return parsed.data;
}

export class StockReservationError extends Error { }

export function reserveOrderStock(
  transaction: Prisma.TransactionClient, orderId: string, eligibleWarehouseIds: string[], durationSeconds: number,
): Promise<{ expiresAt: Date; allocations: Allocation[] }>;
export function reserveOrderStock(
  transaction: Prisma.TransactionClient, orderId: string, eligibleWarehouseIds: string[], durationSeconds: null,
): Promise<{ expiresAt: null; allocations: Allocation[] }>;
export async function reserveOrderStock(
  transaction: Prisma.TransactionClient,
  orderId: string,
  eligibleWarehouseIds: string[],
  durationSeconds: number | null,
) {
  const duration = durationSeconds === null ? null : holdSeconds.parse(durationSeconds);
  const order = await lockOrderForReservation(transaction, orderId);
  if (!order || order.status !== "pending" || order.expiresAt !== null) {
    throw new StockReservationError("Order cannot acquire another stock hold");
  }

  const lines = await findOrderReservationLines(transaction, orderId);
  if (!lines.length || !eligibleWarehouseIds.length) throw new StockReservationError("Order has no eligible stock");

  const warehouses = await lockReservationWarehouses(transaction, eligibleWarehouseIds);
  const variantIds = [...new Set(lines.map((line) => line.variantId))];
  const warehouseIds = warehouses.map(({ id }) => id);
  const balances = await lockSellableBalances(transaction, warehouseIds, variantIds);

  const allocations: Allocation[] = [];
  const increments = new Map<string, number>();
  for (const line of lines) {
    let remaining = line.quantity;
    for (const balance of balances) {
      if (remaining === 0) break;
      if (balance.variantId !== line.variantId || balance.free === 0) continue;
      const quantity = Math.min(balance.free, remaining);
      balance.free -= quantity;
      remaining -= quantity;
      allocations.push({ lineId: line.id, stockId: balance.id, quantity });
      increments.set(balance.id, (increments.get(balance.id) ?? 0) + quantity);
    }
    if (remaining > 0) throw new StockReservationError("Insufficient available stock");
  }

  const expiresAt = duration === null ? null : new Date(Date.now() + duration * 1000);
  await persistStockHold(transaction, orderId, allocations, increments, expiresAt);
  return { expiresAt, allocations };
}
