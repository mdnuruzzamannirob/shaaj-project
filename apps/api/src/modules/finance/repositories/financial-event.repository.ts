import type { Prisma } from "../../../generated/prisma/client.ts";

export function appendFinancialEvent(
  tx: Prisma.TransactionClient,
  args: Prisma.FinancialEventCreateArgs,
) {
  return tx.financialEvent.create(args);
}
