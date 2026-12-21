import { jsonPaisa } from "../../supplier-payables/services/supplier-payables.service.ts";

export function refundResponse<T extends { amount: bigint; merchandiseCredit: bigint; shippingCredit: bigint; taxCredit: bigint }>(row: T) {
  return {
    ...row, amount: jsonPaisa(row.amount), merchandiseCredit: jsonPaisa(row.merchandiseCredit),
    shippingCredit: jsonPaisa(row.shippingCredit), taxCredit: jsonPaisa(row.taxCredit),
  };
}
