import { execFileSync } from "node:child_process";
import { once } from "node:events";
import type { AddressInfo } from "node:net";
import { afterAll, expect, test } from "vitest";
import { createApp } from "../../src/app.ts";
import { createPrismaClient } from "../../src/infrastructure/database/prisma.service.ts";
import { readLocationSeed, seedLocations } from "../../src/modules/locations/locations.service.ts";

const databaseUrl = process.env.TEST_DATABASE_URL;
if (!databaseUrl || new URL(databaseUrl).pathname !== "/shaaj_test") {
  throw new Error("Location tests require the isolated shaaj_test database");
}

const prisma = createPrismaClient(databaseUrl);
const fixture = {
  concept: [
    { code: "98", display: "Test Division" },
    { code: "9801", display: "Test District" },
    { code: "98010001", display: "Test Thana" },
    { code: "99", display: "Other Division" },
  ],
};

afterAll(async () => {
  await prisma.$disconnect();
});

test("seed is repeatable and guards missing or incorrect parents", async () => {
  expect(() => readLocationSeed({
    concept: [{ code: "99", display: "Unrelated" }, ...fixture.concept.slice(1, 3)],
  })).toThrow("missing a parent");
  expect(await seedLocations(prisma, fixture)).toBe(4);
  expect(await seedLocations(prisma, fixture)).toBe(0);

  const district = await prisma.location.findUniqueOrThrow({
    where: { code: "9801" }, include: { parent: true },
  });
  const thana = await prisma.location.findUniqueOrThrow({ where: { code: "98010001" } });
  const unrelated = await prisma.location.findUniqueOrThrow({ where: { code: "99" } });
  expect(district.parent?.code).toBe("98");
  expect(thana.parentId).toBe(district.id);
  await expect(prisma.location.update({
    where: { id: district.id },
    data: { parentId: unrelated.id, parentCode: unrelated.code },
  })).rejects.toThrow();
  await expect(prisma.location.update({
    where: { id: district.id },
    data: { parentId: unrelated.id },
  })).rejects.toThrow();

  const server = createApp(prisma).listen(0, "127.0.0.1");
  try {
    await once(server, "listening");
    const url = `http://127.0.0.1:${(server.address() as AddressInfo).port}/api/v1/locations`;
    const response = await fetch(`${url}?level=upazila&parentId=${district.id}`);
    expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject({ items: [{ code: "98010001", parentId: district.id }], total: 1 });

    await prisma.location.update({ where: { code: "98" }, data: { active: false } });
    expect(await seedLocations(prisma, fixture)).toBe(0);
    const inactive = await fetch(`${url}?level=upazila&parentId=${district.id}`);
    expect(await inactive.json()).toMatchObject({ items: [], total: 0 });
  } finally {
    await new Promise<void>((resolve) => server.close(() => resolve()));
  }
});

const officialSnapshot = process.env.TEST_LOCATION_SNAPSHOT;
test.skipIf(!officialSnapshot)("imports the full verified DGHS snapshot with stable repeat imports", async () => {
  const env = { ...process.env, DATABASE_URL: databaseUrl };
  const script = ["prisma/seeds/locations.seed.ts", officialSnapshot!];
  const first = execFileSync(process.execPath, script, { encoding: "utf8", env });
  expect(first).toContain("8 divisions, 64 districts, 595 upazilas/thanas. Inserted 667 locations.");
  const second = execFileSync(process.execPath, script, { encoding: "utf8", env });
  expect(second).toContain("Inserted 0 locations.");
});
