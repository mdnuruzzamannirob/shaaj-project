export function paymentResponse(
  payment: { id: string; provider: string; status: string; amount: bigint; currency: string } | undefined,
) {
  if (!payment) return null;
  const amount = Number(payment.amount);
  return { ...payment, amount: Number.isSafeInteger(amount) ? amount : payment.amount.toString() };
}
