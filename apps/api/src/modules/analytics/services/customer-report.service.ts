import type { PrismaClient } from "../../../generated/prisma/client.ts";
import { readCustomerActivity } from "../analytics.repository.ts";

export async function customerReport(prisma: PrismaClient, from: string, to: string) {
  const [overall, ...days] = await readCustomerActivity(prisma, from, to);
  const metrics = ({ buyers, repeatOrders }: typeof overall) => ({
    distinctBuyers: Number(buyers),
    repeatOrders: Number(repeatOrders),
  });
  return {
    ...metrics(overall),
    series: days.map((day) => ({ date: day.day, ...metrics(day) })),
  };
}
