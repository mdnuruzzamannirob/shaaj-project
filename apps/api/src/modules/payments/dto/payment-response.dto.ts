export function paymentResponse(
  payment: { id: string; provider: string; status: string; amount: bigint; currency: string } | undefined,
) {
  if (!payment) return null;
  const amount = Number(payment.amount);
  return { ...payment, amount: Number.isSafeInteger(amount) ? amount : payment.amount.toString() };
}

function paisa(value: bigint) {
  const amount = Number(value);
  return Number.isSafeInteger(amount) ? amount : value.toString();
}

export function settlementResponse<T extends { gross: bigint; fee: bigint; net: bigint }>(settlement: T) {
  return { ...settlement, gross: paisa(settlement.gross), fee: paisa(settlement.fee), net: paisa(settlement.net) };
}

export function staffPaymentResponse<T extends {
  amount: bigint; settlement: ({ gross: bigint; fee: bigint; net: bigint }) | null;
}>(payment: T) {
  return { ...payment, amount: paisa(payment.amount), settlement: payment.settlement && settlementResponse(payment.settlement) };
}

export function codStatementResponse<T extends { gross: bigint; fee: bigint; net: bigint; statementDate: Date }>(record: T) {
  return { ...settlementResponse(record), statementDate: record.statementDate.toISOString().slice(0, 10) };
}
