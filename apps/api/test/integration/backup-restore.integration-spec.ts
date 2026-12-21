import assert from "node:assert/strict";
import { test } from "node:test";
import { createPrismaClient } from "../../src/infrastructure/database/prisma.service.ts";
import { processEmailNotifications } from "../../src/modules/notifications/processors/email.processor.ts";

const phase = process.env.SHAAJ_REHEARSAL_PHASE;
const expectedDatabase = phase === "prepare" ? "/shaaj_test" : "/shaaj_restore_rehearsal";
const url = process.env.TEST_DATABASE_URL;
if (!url || !["prepare", "recover"].includes(phase ?? "") || new URL(url).pathname !== expectedDatabase) {
  throw new Error("Use the disposable restore rehearsal databases");
}

const pending = "rehearsal:pending";
const uncertain = "rehearsal:uncertain";
const email = "restore-rehearsal@example.test";

test("notification recovery: " + phase, async () => {
  const prisma = createPrismaClient(url);
  try {
    if (phase === "prepare") {
      const user = await prisma.user.create({ data: {
        email, kind: "CUSTOMER", status: "ACTIVE", passwordHash: "fixture", verifiedAt: new Date(),
        customer: { create: { name: "Recovery fixture", phone: "+8801700000000", locale: "en", preferences: { emailEnabled: true } } },
      } });
      const createdAt = new Date("2000-01-01T00:00:00Z");
      await prisma.notification.createMany({ data: [
        { eventKey: pending, userId: user.id, channel: "email", message: pending, status: "queued", createdAt },
        { eventKey: uncertain, userId: user.id, channel: "email", message: uncertain, status: "sending", attempts: 1, createdAt, updatedAt: createdAt },
      ] });
      await prisma.outbox.create({ data: {
        eventKey: "rehearsal:outbox", kind: "rehearsal", payload: { fixture: true },
      } });
      return;
    }

    const sent: string[] = [];
    const send = async (to: string, message: string) => {
      if (to === email) sent.push(message);
    };
    await Promise.all([processEmailNotifications(prisma, send, 1), processEmailNotifications(prisma, send, 1)]);
    assert.deepEqual(sent, [pending]);
    const outbox = await prisma.outbox.findUniqueOrThrow({ where: { eventKey: "rehearsal:outbox" } });
    assert.equal(outbox.sentAt, null);
    assert.equal(outbox.attempts, 0);
    const notices = await prisma.notification.findMany({
      where: { eventKey: { in: [pending, uncertain] } },
      orderBy: { eventKey: "asc" },
      select: { eventKey: true, status: true, attempts: true },
    });
    assert.deepEqual(notices, [
      { eventKey: pending, status: "submitted", attempts: 1 },
      { eventKey: uncertain, status: "review", attempts: 1 },
    ]);
  } finally {
    await prisma.$disconnect();
  }
});
