import { createHash } from "node:crypto";
import { Prisma, type PrismaClient } from "../../generated/prisma/client.ts";
import { recordStaffMutation } from "../audit/audit.service.ts";
import { adminManagementGrants } from "../permissions/constants/permissions.constant.ts";

export type AccessMutation =
  | { kind: "createRole"; name: string; permissions: string[] }
  | { kind: "updateRole"; id: string; name: string; permissions: string[] }
  | { kind: "updateStaff"; id: string; name: string; email: string; roleIds: string[]; active: boolean };

export class StaffAccessError extends Error {
  readonly status: 400 | 403 | 404 | 409;

  constructor(status: 400 | 403 | 404 | 409) {
    super("Staff access update rejected");
    this.status = status;
  }
}

function requireDelegable(actorGrants: Set<string>, codes: string[]): void {
  if (codes.some((code) => !actorGrants.has(code))) throw new StaffAccessError(403);
}

async function updateStaff(
  transaction: Prisma.TransactionClient,
  actorGrants: Set<string>,
  input: Extract<AccessMutation, { kind: "updateStaff" }>,
) {
  const staff = await transaction.user.findUnique({
    where: { id: input.id, kind: "STAFF" },
    include: { roles: { include: { role: { include: { permissions: { include: { permission: true } } } } } } },
  });
  if (!staff) throw new StaffAccessError(404);

  const roles = await transaction.role.findMany({
    where: { id: { in: input.roleIds } },
    include: { permissions: { include: { permission: true } } },
  });
  if (roles.length !== input.roleIds.length) throw new StaffAccessError(400);

  const existingGrants = staff.roles.flatMap(({ role }) => role.permissions.map(({ permission }) => permission.code));
  const nextGrants = roles.flatMap(({ permissions }) => permissions.map(({ permission }) => permission.code));
  requireDelegable(actorGrants, [...existingGrants, ...nextGrants]);

  await transaction.user.update({
    where: { id: staff.id },
    data: {
      displayName: input.name,
      email: input.email,
      status: input.active ? "ACTIVE" : "DISABLED",
    },
  });
  await transaction.userRole.deleteMany({ where: { userId: staff.id, roleId: { notIn: input.roleIds } } });
  await transaction.userRole.createMany({
    data: roles.map(({ id }) => ({ userId: staff.id, roleId: id })),
    skipDuplicates: true,
  });
  await transaction.session.updateMany({
    where: { userId: staff.id, revokedAt: null },
    data: { revokedAt: new Date() },
  });
  return { id: staff.id };
}

async function writeRole(
  transaction: Prisma.TransactionClient,
  actorGrants: Set<string>,
  input: Exclude<AccessMutation, { kind: "updateStaff" }>,
) {
  requireDelegable(actorGrants, input.permissions);
  const permissions = await transaction.permission.findMany({
    where: { code: { in: input.permissions } },
    select: { id: true },
  });
  if (permissions.length !== input.permissions.length) throw new StaffAccessError(400);

  if (input.kind === "createRole") {
    return transaction.role.create({
      data: {
        name: input.name,
        permissions: { createMany: { data: permissions.map(({ id }) => ({ permissionId: id })) } },
      },
      select: { id: true },
    });
  }

  const role = await transaction.role.findUnique({
    where: { id: input.id },
    include: { permissions: { include: { permission: true } } },
  });
  if (!role) throw new StaffAccessError(404);
  requireDelegable(actorGrants, role.permissions.map(({ permission }) => permission.code));

  await transaction.role.update({ where: { id: role.id }, data: { name: input.name } });
  await transaction.rolePermission.deleteMany({
    where: { roleId: role.id, permissionId: { notIn: permissions.map(({ id }) => id) } },
  });
  await transaction.rolePermission.createMany({
    data: permissions.map(({ id }) => ({ roleId: role.id, permissionId: id })),
    skipDuplicates: true,
  });

  await transaction.session.updateMany({
    where: { revokedAt: null, user: { roles: { some: { roleId: role.id } } } },
    data: { revokedAt: new Date() },
  });
  return { id: role.id };
}

export async function mutateStaffAccess(
  prisma: PrismaClient,
  actor: { userId: string; sessionId: string },
  idempotencyKey: string,
  input: AccessMutation,
) {
  try {
    return await prisma.$transaction(async (transaction) => {
      // Serialize changes that can remove the last administrator.
      await transaction.$queryRaw`SELECT 1 FROM pg_advisory_xact_lock(102717, 9)`;
      const actorSession = await transaction.session.findFirst({
        where: {
          id: actor.sessionId,
          userId: actor.userId,
          revokedAt: null,
          expiresAt: { gt: new Date() },
          user: { kind: "STAFF", status: "ACTIVE" },
        },
        select: { id: true },
      });
      if (!actorSession) throw new StaffAccessError(403);

      const grants = await transaction.rolePermission.findMany({
        where: { role: { users: { some: { userId: actor.userId } } } },
        select: { permission: { select: { code: true } } },
      });
      const actorGrants = new Set(grants.map(({ permission }) => permission.code));
      const required = {
        createRole: "roles.create",
        updateRole: "roles.update",
        updateStaff: "users.update",
      };
      requireDelegable(actorGrants, [required[input.kind], "roles.assign"]);

      const scope = `${actor.userId}:${input.kind}`;
      const stableInput = input.kind === "updateStaff"
        ? { ...input, roleIds: [...input.roleIds].sort() }
        : { ...input, permissions: [...input.permissions].sort() };
      const requestHash = createHash("sha256").update(JSON.stringify(stableInput)).digest("hex");
      const where = { scope_key: { scope, key: idempotencyKey } };
      const prior = await transaction.idempotency.findUnique({ where });
      if (prior && prior.expiresAt > new Date()) {
        if (prior.requestHash !== requestHash) throw new StaffAccessError(409);
        return prior.result;
      }
      if (prior) await transaction.idempotency.delete({ where });

      const result = input.kind === "updateStaff"
        ? await updateStaff(transaction, actorGrants, input)
        : await writeRole(transaction, actorGrants, input);

      const administrator = await transaction.user.findFirst({
        where: {
          kind: "STAFF",
          status: "ACTIVE",
          AND: adminManagementGrants.map((code) => ({
            roles: { some: { role: { permissions: { some: { permission: { code } } } } } },
          })),
        },
        select: { id: true },
      });
      if (!administrator) throw new StaffAccessError(409);

      const target = input.kind === "updateStaff" ? "users" : "roles";
      const auditAction = { createRole: "role.create", updateRole: "role.update", updateStaff: "staff.update" } as const;
      await recordStaffMutation(transaction, actor.userId, auditAction[input.kind], `${target}/${result.id}`);

      await transaction.idempotency.create({
        data: {
          scope,
          key: idempotencyKey,
          requestHash,
          result,
          expiresAt: new Date(Date.now() + 24 * 60 * 60 * 1000),
        },
      });
      return result;
    });
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
      throw new StaffAccessError(409);
    }
    throw error;
  }
}
