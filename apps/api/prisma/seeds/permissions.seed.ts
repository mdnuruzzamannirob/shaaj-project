import { createPrismaClient } from "../../src/infrastructure/database/prisma.service.ts";

const databaseUrl = process.env.DATABASE_URL;
const roleName = process.env.AUDIT_READER_ROLE;
if (!databaseUrl || !roleName) {
  console.error("Provide DATABASE_URL and AUDIT_READER_ROLE.");
  process.exitCode = 1;
} else {
  const prisma = createPrismaClient(databaseUrl);
  try {
    await prisma.$transaction(async (transaction) => {
      await transaction.$queryRaw`SELECT 1 FROM pg_advisory_xact_lock(102717, 9)`;
      const role = await transaction.role.findUniqueOrThrow({ where: { name: roleName }, select: { id: true } });
      const permission = await transaction.permission.upsert({
        where: { code: "audit.read" },
        update: {},
        create: { code: "audit.read", description: "Read staff mutation history" },
      });
      const grant = { roleId: role.id, permissionId: permission.id };
      await transaction.rolePermission.upsert({
        where: { roleId_permissionId: grant }, update: {}, create: grant,
      });
      await transaction.session.updateMany({
        where: { revokedAt: null, user: { roles: { some: { roleId: role.id } } } },
        data: { revokedAt: new Date() },
      });
    });
    console.info("Audit read permission granted to the selected role.");
  } catch {
    console.error("Audit permission could not be granted. Verify the selected role and database.");
    process.exitCode = 1;
  } finally {
    await prisma.$disconnect();
  }
}
