import { z } from "zod";
import { createPrismaClient } from "../../src/infrastructure/database/prisma.service.ts";
import { emailSchema } from "../../src/modules/auth/schemas/register.schema.ts";
import { hashPassword } from "../../src/modules/auth/services/password.service.ts";

import { staffEditorPermissions } from "../../src/modules/permissions/constants/permissions.constant.ts";

const input = z.object({
  DATABASE_URL: z.url(),
  BOOTSTRAP_STAFF_EMAIL: emailSchema,
  BOOTSTRAP_STAFF_NAME: z.string().trim().min(1).max(120),
  BOOTSTRAP_STAFF_PASSWORD: z.string().refine((password) => {
    const size = [...password].length;
    return size >= 15 && size <= 128;
  }),
}).safeParse(process.env);

if (!input.success) {
  console.error("Provide DATABASE_URL, BOOTSTRAP_STAFF_EMAIL, BOOTSTRAP_STAFF_NAME and a password of 15–128 characters.");
  process.exitCode = 1;
} else {
  const prisma = createPrismaClient(input.data.DATABASE_URL);
  try {
    const passwordHash = await hashPassword(input.data.BOOTSTRAP_STAFF_PASSWORD);
    await prisma.$transaction(async (transaction) => {
      await transaction.$queryRaw`SELECT 1 FROM pg_advisory_xact_lock(102717, 9)`;
      const grantRole = await transaction.role.upsert({
        where: { name: "Administrator" },
        update: {},
        create: { name: "Administrator" },
      });
      const count = await transaction.rolePermission.count({ where: { roleId: grantRole.id } });
      if (count === 0) {
        for (const [code, description] of Object.entries(staffEditorPermissions)) {
          const permission = await transaction.permission.upsert({
            where: { code },
            update: {},
            create: { code, description },
          });
          await transaction.rolePermission.create({ data: { roleId: grantRole.id, permissionId: permission.id } });
        }
      }
      await transaction.user.create({
        data: {
          email: input.data.BOOTSTRAP_STAFF_EMAIL,
          displayName: input.data.BOOTSTRAP_STAFF_NAME,
          passwordHash,
          kind: "STAFF",
          status: "ACTIVE",
          roles: { create: { roleId: grantRole.id } },
        },
      });
    });
    console.info("Staff account and login grant created.");
  } catch {
    console.error("Staff account could not be created. Check the database and use an unused email.");
    process.exitCode = 1;
  } finally {
    await prisma.$disconnect();
  }
}
