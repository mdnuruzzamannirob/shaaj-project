export function orderSummary(order: { id: string; number: string; status: string; total: bigint | null }) {
  return { id: order.id, orderNumber: order.number, status: order.status, total: Number(order.total) };
}

export function orderTimeline(events: { status: string; createdAt: Date }[]) {
  return events.map(({ status, createdAt }) => ({ status, createdAt: createdAt.toISOString() }));
}

export function orderLines(lines: { variantId: string; quantity: number; unitPrice: bigint | null }[]) {
  return lines.map(({ variantId, quantity, unitPrice }) => ({ variantId, quantity, unitPrice: Number(unitPrice) }));
}
