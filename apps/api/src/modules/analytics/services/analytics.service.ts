import type { PrismaClient } from "../../../generated/prisma/client.ts";
import { insertVisit, readConversionRows } from "../analytics.repository.ts";

export async function recordVisit(prisma: PrismaClient, key: string) {
  await insertVisit(prisma, key);
}

export async function conversionReport(prisma: PrismaClient, from: string, to: string) {
  const [overall, ...days] = await readConversionRows(prisma, from, to);
  const metrics = ({ visits, converted }: typeof overall) => ({
    visits: Number(visits),
    convertedVisits: Number(converted),
    conversionRate: visits === 0n ? null : Number(converted) / Number(visits),
  });
  return { ...metrics(overall), series: days.map((day) => ({ date: day.day, ...metrics(day) })) };
}
