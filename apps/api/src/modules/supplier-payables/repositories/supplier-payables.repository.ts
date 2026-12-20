import { Prisma, type PrismaClient } from "../../../generated/prisma/client.ts";

const nextDay = (day: string) => new Date(new Date(day).getTime() + 86_400_000);

export function listBalanceRows(
  prisma: PrismaClient,
  { supplierId, from, to, page, limit }: { supplierId?: string; from?: string; to?: string; page: number; limit: number },
) {
  const supplier = supplierId ? Prisma.sql`AND supplier_id = ${supplierId}::uuid` : Prisma.empty;
  const lower = from ? Prisma.sql`AND occurred_at >= ${new Date(from)}` : Prisma.empty;
  const upper = to ? Prisma.sql`AND occurred_at < ${nextDay(to)}` : Prisma.empty;
  const totals = Prisma.sql`
      SELECT supplier_id AS "supplierId",
             COALESCE(SUM(amount) FILTER (WHERE kind = 'receipt'), 0)::text AS liability,
             COALESCE(SUM(amount) FILTER (WHERE kind = 'payment'), 0)::text AS paid,
             COALESCE(SUM(amount) FILTER (WHERE kind = 'credit'), 0)::text AS credits
      FROM supplier_entries
      WHERE kind IN ('receipt', 'payment', 'credit') ${supplier} ${lower} ${upper}
      GROUP BY supplier_id
    `;
  return prisma.$transaction([
    prisma.$queryRaw<{ total: number }[]>`SELECT count(*)::int AS total FROM (${totals}) AS balances`,
    prisma.$queryRaw<{ supplierId: string; liability: string; paid: string; credits: string }[]>`
        SELECT * FROM (${totals}) AS balances ORDER BY "supplierId" OFFSET ${(page - 1) * limit} LIMIT ${limit}
      `,
  ], { isolationLevel: "RepeatableRead" });
}

export async function listSupplierEntryRecords(prisma: PrismaClient, where: Prisma.SupplierEntryWhereInput, page: number, limit: number) {
  return prisma.$transaction([
    prisma.supplierEntry.count({ where }),
    prisma.supplierEntry.findMany({
      where, orderBy: [{ occurredAt: "desc" }, { id: "desc" }], skip: (page - 1) * limit, take: limit,
      select: {
        id: true, supplierId: true, kind: true, amount: true, reference: true, occurredAt: true, evidenceRef: true,
        paymentAllocations: { select: { receiptEntryId: true, amount: true }, orderBy: { receiptEntryId: "asc" } },
      },
    }),
  ], { isolationLevel: "RepeatableRead" });
}
