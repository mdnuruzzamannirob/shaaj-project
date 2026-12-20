const cancellableStatuses = new Set(["confirmed", "packed"]);

export function canCancelCodOrder(order: { status: string; paymentMethod: string | null; shipments: { id: string }[] }) {
  return order.paymentMethod === "cod" && cancellableStatuses.has(order.status) && order.shipments.length === 0;
}
