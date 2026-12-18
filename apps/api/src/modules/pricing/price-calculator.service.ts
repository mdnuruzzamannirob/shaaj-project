export function effectivePrice(
  price: { regular: bigint; sale: bigint | null; startsAt: Date | null; endsAt: Date | null },
  at: Date,
): bigint {
  return price.sale !== null && price.startsAt && price.endsAt && price.startsAt <= at && at < price.endsAt
    ? price.sale
    : price.regular;
}
