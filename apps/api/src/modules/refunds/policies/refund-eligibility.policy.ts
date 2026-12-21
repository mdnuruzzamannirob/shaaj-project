import type { findRefundForAction, listCommittedRefunds } from "../refunds.repository.ts";

type Claim = NonNullable<NonNullable<Awaited<ReturnType<typeof findRefundForAction>>>["claim"]>;
type Credits = { merchandiseCredit: bigint; shippingCredit: bigint; taxCredit: bigint };
type Refunds = Awaited<ReturnType<typeof listCommittedRefunds>>;

export function refundComponents(claim: Claim, shipping: bigint, committed: Refunds): Credits | null {
  const { line, receivedQuantity } = claim;
  if (claim.status !== "inspected" || !receivedQuantity || (claim.exchange && claim.exchange.status !== "rejected")
    || line.unitPrice === null || line.discount === null || line.tax === null) return null;
  const total = line.unitPrice * BigInt(line.quantity) - line.discount;
  const matching = committed.filter(({ claim }) => claim?.lineId === line.id);
  const units = matching.reduce((sum, { claim }) => sum + (claim?.receivedQuantity ?? 0), receivedQuantity);
  if (units > line.quantity || total < 0n) return null;
  const prorate = (value: bigint) => value * BigInt(units) / BigInt(line.quantity);
  const merchandiseCredit = prorate(total) - matching.reduce((sum, record) => sum + record.merchandiseCredit, 0n);
  const taxCredit = prorate(line.tax) - matching.reduce((sum, record) => sum + record.taxCredit, 0n);
  const shippingCredit = shipping - committed.reduce((sum, record) => sum + record.shippingCredit, 0n);
  if (merchandiseCredit < 0n || taxCredit < 0n || shippingCredit < 0n) return null;
  const perClaimCeiling = (value: bigint) =>
    (value * BigInt(receivedQuantity) + BigInt(line.quantity - 1)) / BigInt(line.quantity);
  const merchandiseLimit = perClaimCeiling(total);
  const taxLimit = perClaimCeiling(line.tax);
  return {
    merchandiseCredit: merchandiseCredit < merchandiseLimit ? merchandiseCredit : merchandiseLimit,
    shippingCredit,
    taxCredit: taxCredit < taxLimit ? taxCredit : taxLimit,
  };
}

export function refundTotal(credits: Credits) {
  return credits.merchandiseCredit + credits.shippingCredit + credits.taxCredit;
}
