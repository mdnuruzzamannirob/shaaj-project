import { createPrismaClient } from "../../src/infrastructure/database/prisma.service.ts";

const permissions = {
  "settings.read": "Read protected store settings",
  "settings.create": "Create store settings",
  "settings.update": "Update store settings",
};

const databaseUrl = process.env.DATABASE_URL;
const roleName = process.env.SETTINGS_OPERATOR_ROLE;
if (!databaseUrl || !roleName) {
  console.error("Provide DATABASE_URL and SETTINGS_OPERATOR_ROLE.");
  process.exitCode = 1;
} else {
  const prisma = createPrismaClient(databaseUrl);
  try {
    await prisma.$transaction(async (transaction) => {
      await transaction.$queryRaw`SELECT 1 FROM pg_advisory_xact_lock(102717, 9)`;
      const role = await transaction.role.findUniqueOrThrow({ where: { name: roleName }, select: { id: true } });
      for (const [code, description] of Object.entries(permissions)) {
        const permission = await transaction.permission.upsert({
          where: { code }, update: {}, create: { code, description },
        });
        const grant = { roleId: role.id, permissionId: permission.id };
        await transaction.rolePermission.upsert({
          where: { roleId_permissionId: grant }, update: {}, create: grant,
        });
      }
      await transaction.session.updateMany({
        where: { revokedAt: null, user: { roles: { some: { roleId: role.id } } } },
        data: { revokedAt: new Date() },
      });
    });
    console.info("Settings permissions granted to the selected role.");
  } catch {
    console.error("Settings permissions could not be granted. Verify the selected role and database.");
    process.exitCode = 1;
  } finally {
    await prisma.$disconnect();
  }
}
