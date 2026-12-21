type FulfillmentOrder = {
  status: string; riskStatus: string | null; paymentMethod: string | null; total: bigint | null;
  payments: { provider: string; status: string; amount: bigint; currency: string; verifiedAt: Date | null; reviewReason: string | null }[];
  lines: { quantity: number; reservations: { quantity: number }[] }[]; shipments: { id: string }[];
};

export function hasFulfillmentFundsAndRisk(order: FulfillmentOrder) {
  return ["confirmed", "packed"].includes(order.status) && ["cleared", "approved"].includes(order.riskStatus ?? "")
    && order.payments.some((payment) => payment.provider === order.paymentMethod && payment.amount === order.total
      && payment.currency === "BDT" && payment.reviewReason === null
      && (payment.provider === "cod" ? payment.status === "pending"
        : ["bkash", "sslcommerz"].includes(payment.provider) && payment.status === "paid" && payment.verifiedAt !== null));
}

export function hasPackingPrerequisites(order: FulfillmentOrder) {
  return hasFulfillmentFundsAndRisk(order) && order.shipments.length === 0 && order.lines.length > 0
    && order.lines.every((line) => line.quantity > 0 && line.reservations.reduce((sum, hold) => sum + hold.quantity, 0) === line.quantity);
}
