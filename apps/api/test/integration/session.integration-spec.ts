import { createHash, randomUUID } from "node:crypto";
import { afterAll, expect, test } from "vitest";
import { createPrismaClient } from "../../src/infrastructure/database/prisma.service.ts";
import {
  createSession,
  revokeSession,
  rotateSession,
} from "../../src/modules/auth/services/session.service.ts";

const connectionString = process.env.TEST_DATABASE_URL;
if (!connectionString || new URL(connectionString).pathname !== "/shaaj_test") {
  throw new Error("Session tests require the isolated shaaj_test database");
}
const prisma = createPrismaClient(connectionString);

afterAll(async () => {
  await prisma.$disconnect();
});

async function fixtureUser() {
  return prisma.user.create({
    data: {
      email: `session-${randomUUID()}@example.test`,
      kind: "CUSTOMER",
      status: "ACTIVE",
      passwordHash: "session-service fixture",
      verifiedAt: new Date(),
    },
  });
}

test("refresh proofs are stored as digests and reuse revokes the whole family", async () => {
  const user = await fixtureUser();
  const first = await createSession(prisma, user.id);
  const stored = await prisma.sessionRefresh.findFirstOrThrow({
    where: { sessionId: first.session.id },
  });
  expect(stored.digest).toBe(createHash("sha256").update(first.refresh).digest("hex"));
  expect(await rotateSession(prisma, first.refresh, "STAFF")).toBeNull();

  const rotations = await Promise.all([
    rotateSession(prisma, first.refresh, "CUSTOMER"),
    rotateSession(prisma, first.refresh, "CUSTOMER"),
  ]);
  const issued = rotations.filter((rotation) => rotation !== null);
  expect(issued).toHaveLength(1);
  expect(issued[0].refresh).not.toBe(first.refresh);
  expect(await rotateSession(prisma, issued[0].refresh, "CUSTOMER")).toBeNull();

  const revoked = await prisma.session.findUniqueOrThrow({ where: { id: first.session.id } });
  expect(revoked.revokedAt).toBeInstanceOf(Date);
});

test("logout revokes one family and an expired family cannot refresh", async () => {
  const user = await fixtureUser();
  const current = await createSession(prisma, user.id);
  const second = await createSession(prisma, user.id);
  const expired = await createSession(prisma, user.id);

  await revokeSession(prisma, current.session.id, user.id);
  expect(await rotateSession(prisma, current.refresh, "CUSTOMER")).toBeNull();
  expect(await rotateSession(prisma, second.refresh, "CUSTOMER")).not.toBeNull();

  await prisma.session.update({
    where: { id: expired.session.id },
    data: { expiresAt: new Date(Date.now() - 1000) },
  });
  expect(await rotateSession(prisma, expired.refresh, "CUSTOMER")).toBeNull();
});
