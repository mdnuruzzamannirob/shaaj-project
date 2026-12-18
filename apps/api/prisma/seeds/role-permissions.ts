import { createPrismaClient } from "../../src/infrastructure/database/prisma.service.ts";

export async function grantOperatorPermissions(
  roleVariable: string,
  permissions: Record<string, string>,
  label: string,
): Promise<void> {
  const databaseUrl = process.env.DATABASE_URL;
  const roleName = process.env[roleVariable];
  if (!databaseUrl || !roleName) {
    console.error(`Provide DATABASE_URL and ${roleVariable}.`);
    process.exitCode = 1;
    return;
  }

  const prisma = createPrismaClient(databaseUrl);
  try {
    await prisma.$transaction(async (transaction) => {
      await transaction.$queryRaw`SELECT 1 FROM pg_advisory_xact_lock(102717, 9)`;
      const role = await transaction.role.findUniqueOrThrow({ where: { name: roleName }, select: { id: true } });
      const grants = [];
      for (const [code, description] of Object.entries(permissions)) {
        const permission = await transaction.permission.upsert({
          where: { code }, update: {}, create: { code, description },
        });
        grants.push({ roleId: role.id, permissionId: permission.id });
      }

      const added = await transaction.rolePermission.createMany({ data: grants, skipDuplicates: true });
      if (added.count > 0) {
        await transaction.session.updateMany({
          where: { revokedAt: null, user: { roles: { some: { roleId: role.id } } } },
          data: { revokedAt: new Date() },
        });
      }
    });
    console.info(`${label} granted to the selected role.`);
  } catch {
    console.error("Permissions could not be granted. Verify the selected role and database.");
    process.exitCode = 1;
  } finally {
    await prisma.$disconnect();
  }
}
