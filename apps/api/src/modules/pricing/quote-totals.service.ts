type Rounding = "down" | "half-up";

type QuoteLine = {
  id: string;
  amount: bigint;
  discountEligible?: boolean;
};

type Campaign = {
  startsAt: Date;
  endsAt: Date;
  rateBp: number;
  minimumSubtotal: bigint;
};

const basisPoints = 10_000n;

function rate(amount: bigint, rateBp: number, rounding: Rounding): bigint {
  if (!Number.isInteger(rateBp) || rateBp < 0 || rateBp > Number(basisPoints)) {
    throw new RangeError("Rate must be between 0 and 10000 basis points");
  }
  const scaled = amount * BigInt(rateBp);
  return (scaled + (rounding === "half-up" ? basisPoints / 2n : 0n)) / basisPoints;
}

function allocate(total: bigint, lines: readonly QuoteLine[]): Map<string, bigint> {
  const subtotal = lines.reduce((sum, line) => sum + line.amount, 0n);
  if (subtotal === 0n) return new Map(lines.map(({ id }) => [id, 0n]));

  const shares = lines.map(({ id, amount }) => ({
    id,
    value: total * amount / subtotal,
    remainder: total * amount % subtotal,
  })).sort((a, b) => {
    if (a.remainder !== b.remainder) return a.remainder > b.remainder ? -1 : 1;
    return a.id < b.id ? -1 : a.id === b.id ? 0 : 1;
  });

  let remaining = total - shares.reduce((sum, share) => sum + share.value, 0n);
  return new Map(shares.map(({ id, value }) => {
    if (remaining === 0n) return [id, value];
    remaining -= 1n;
    return [id, value + 1n];
  }));
}

export function calculateCampaignQuote(input: {
  lines: readonly QuoteLine[];
  shipping: bigint;
  taxRateBp: number;
  rounding: Rounding;
  at: Date;
  campaign?: Campaign;
}) {
  const { lines, shipping, taxRateBp, rounding, at, campaign } = input;
  if (shipping < 0n || lines.some(({ amount }) => amount < 0n) || new Set(lines.map(({ id }) => id)).size !== lines.length) {
    throw new RangeError("Quote lines must have distinct IDs and nonnegative amounts");
  }

  const subtotal = lines.reduce((sum, line) => sum + line.amount, 0n);
  const eligibleLines = lines.filter(({ discountEligible }) => discountEligible !== false);
  const eligibleSubtotal = eligibleLines.reduce((sum, line) => sum + line.amount, 0n);
  const discounts = campaign && campaign.startsAt <= at && at < campaign.endsAt && eligibleSubtotal >= campaign.minimumSubtotal
    ? rate(eligibleSubtotal, campaign.rateBp, rounding)
    : 0n;
  const discountShares = allocate(discounts, eligibleLines);
  const net = lines.map(({ id, amount }) => ({ id, amount: amount - (discountShares.get(id) ?? 0n) }));
  const tax = rate(subtotal - discounts, taxRateBp, rounding);
  const taxShares = allocate(tax, net);

  return {
    subtotal, discounts, tax, shipping, total: subtotal - discounts + tax + shipping,
    lines: lines.map(({ id, amount }) => ({
      id, subtotal: amount, discount: discountShares.get(id) ?? 0n, tax: taxShares.get(id) ?? 0n,
    })),
  };
}
