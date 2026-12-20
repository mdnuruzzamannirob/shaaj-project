const cancellableStatuses = new Set(["confirmed", "packed"]);

export function canCancelCodOrder(order: {
  status: string; paymentMethod: string | null; shipments: { id: string }[]; payments: { status: string }[];
}) {
  return order.paymentMethod === "cod" && cancellableStatuses.has(order.status) && order.shipments.length === 0
    && order.payments.every(({ status }) => status === "pending");
}
