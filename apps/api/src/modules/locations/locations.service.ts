import { z } from "zod";
import type { Prisma, PrismaClient } from "../../generated/prisma/client.ts";

export const locationLevels = ["division", "district", "upazila"] as const;
type LocationLevel = typeof locationLevels[number];

const concepts = z.object({
  concept: z.array(z.object({
    code: z.string().regex(/^\d+$/),
    display: z.string().trim().min(1).max(150),
  })).nonempty(),
});

function levelFor(code: string): LocationLevel | undefined {
  if (code.length === 2) return "division";
  if (code.length === 4) return "district";
  if (code.length === 8) return "upazila";
}

export function readLocationSeed(source: unknown) {
  const layers = {
    division: [] as Array<{ code: string; name: string; parentCode: string | null }>,
    district: [] as Array<{ code: string; name: string; parentCode: string | null }>,
    upazila: [] as Array<{ code: string; name: string; parentCode: string | null }>,
  };
  const codes = new Set<string>();
  const rows = concepts.parse(source).concept;

  for (const { code, display } of rows) {
    const level = levelFor(code);
    if (!level) continue;
    if (codes.has(code)) throw new Error("Duplicate location code in registry snapshot");
    codes.add(code);
    const parentCode = level === "division" ? null : code.slice(0, level === "district" ? 2 : 4);
    layers[level].push({ code, name: display, parentCode });
  }

  for (const level of locationLevels) {
    if (!layers[level].length) throw new Error(`Registry snapshot is missing the ${level} level`);
    for (const { parentCode } of layers[level]) {
      if (parentCode && !codes.has(parentCode)) throw new Error("Registry snapshot is missing a parent location");
    }
  }
  return layers;
}

export async function seedLocations(prisma: PrismaClient, source: unknown): Promise<number> {
  const levels = readLocationSeed(source);
  return prisma.$transaction(async (transaction) => {
    await transaction.$queryRaw`SELECT 1 FROM pg_advisory_xact_lock(102717, 20)`;
    const ids = new Map<string, string>();
    let inserted = 0;

    for (const level of locationLevels) {
      const records = levels[level].map((row) => {
        const parentId = row.parentCode ? ids.get(row.parentCode) : null;
        if (row.parentCode && !parentId) throw new Error("Could not resolve a registry parent");
        return { ...row, level, parentId };
      });

      const batch = await transaction.location.createMany({ data: records, skipDuplicates: true });
      inserted += batch.count;
      const stored = await transaction.location.findMany({
        where: { code: { in: records.map(({ code }) => code) } },
        select: { id: true, code: true },
      });
      for (const { id, code } of stored) ids.set(code, id);
    }
    return inserted;
  }, { timeout: 30_000 });
}

export function activeLocationScope(): Prisma.LocationWhereInput {
  return {
    active: true,
    OR: [
      { level: "division" },
      { level: "district", parent: { active: true } },
      { level: "upazila", parent: { active: true, parent: { active: true } } },
    ],
  };
}
