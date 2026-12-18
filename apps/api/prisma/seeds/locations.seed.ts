import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import { createPrismaClient } from "../../src/infrastructure/database/prisma.service.ts";
import { readLocationSeed, seedLocations } from "../../src/modules/locations/locations.service.ts";

const source = "https://fhir.dghs.gov.bd/core/CodeSystem-bd-geocodes.json";
const checksum = "ee0847d124f5061966b33e505a105bcf903be0a32ba35e2930841faff9438616";

async function downloadSnapshot(): Promise<string> {
  const response = await fetch(source, { signal: AbortSignal.timeout(15_000) });
  if (!response.ok) throw new Error("Could not download the DGHS registry snapshot");
  return response.text();
}

const databaseUrl = process.env.DATABASE_URL;
if (!databaseUrl) {
  console.error("Provide DATABASE_URL for the target location registry.");
  process.exitCode = 1;
} else {
  const prisma = createPrismaClient(databaseUrl);
  try {
    const snapshot = process.argv[2] ? await readFile(process.argv[2], "utf8") : await downloadSnapshot();
    if (createHash("sha256").update(snapshot).digest("hex") !== checksum) {
      throw new Error("The DGHS registry snapshot differs from the verified snapshot");
    }
    const data = JSON.parse(snapshot);
    const { division, district, upazila } = readLocationSeed(data);
    const inserted = await seedLocations(prisma, data);
    console.info(`Registry: ${division.length} divisions, ${district.length} districts, ${upazila.length} upazilas/thanas. Inserted ${inserted} locations.`);
  } catch (error) {
    if (error instanceof Error && (error.message.startsWith("The DGHS registry") || error.message.startsWith("Could not download"))) {
      console.error(error.message);
    } else {
      console.error("Could not seed the location registry. Check the snapshot, migration and database connection.");
    }
    process.exitCode = 1;
  } finally {
    await prisma.$disconnect();
  }
}
