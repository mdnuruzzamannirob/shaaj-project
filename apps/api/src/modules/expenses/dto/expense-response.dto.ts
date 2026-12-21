import { jsonPaisa } from "../../supplier-payables/services/supplier-payables.service.ts";

export function expenseResponse<T extends { amount: bigint; incurredAt: Date }>(row: T) {
  return { ...row, amount: jsonPaisa(row.amount), incurredAt: row.incurredAt.toISOString().slice(0, 10) };
}
