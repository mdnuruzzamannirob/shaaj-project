import { createHash } from "node:crypto";
import { Prisma, type PrismaClient } from "../../generated/prisma/client.ts";
import { recordStaffMutation } from "../audit/audit.service.ts";
import { privacyPolicySchema, publicSettings, type SettingInput } from "./schemas/update-settings.schema.ts";

export class SettingWriteError extends Error {
  readonly status: 403 | 404 | 409;

  constructor(status: 403 | 404 | 409) {
    super("Setting update rejected");
    this.status = status;
  }
}

export async function listPublicSettings(prisma: PrismaClient, page: number, limit: number) {
  const rows = await prisma.setting.findMany({
    where: { public: true, key: { in: Object.keys(publicSettings) } },
    select: { id: true, key: true, value: true, public: true },
    orderBy: { key: "asc" },
  });
  const visible = rows.flatMap((row) => {
    const schema = publicSettings[row.key as keyof typeof publicSettings];
    const result = schema.safeParse(row.value);
    return result.success ? [{ ...row, value: result.data }] : [];
  });
  return { items: visible.slice((page - 1) * limit, page * limit), page, limit, total: visible.length, public: true };
}

export async function writeSetting(
  prisma: PrismaClient,
  actor: { userId: string; sessionId: string },
  key: string,
  input: SettingInput,
  id?: string,
) {
  const scope = `${actor.userId}:settings:${id ?? "create"}`;
  const permission = id ? "settings.update" : "settings.create";
  const requestHash = createHash("sha256").update(JSON.stringify(input)).digest("hex");

  try {
    return await prisma.$transaction(async (transaction) => {
      await transaction.$queryRaw`SELECT 1 FROM pg_advisory_xact_lock(hashtextextended(${`${scope}:${key}`}, 0))`;
      const session = await transaction.session.findFirst({
        where: {
          id: actor.sessionId,
          userId: actor.userId,
          revokedAt: null,
          expiresAt: { gt: new Date() },
          user: {
            status: "ACTIVE",
            kind: "STAFF",
            roles: { some: { role: { permissions: { some: { permission: { code: permission } } } } } },
          },
        },
        select: { id: true },
      });
      if (!session) throw new SettingWriteError(403);

      const where = { scope_key: { scope, key } };
      const prior = await transaction.idempotency.findUnique({ where });
      if (prior && prior.expiresAt > new Date()) {
        if (prior.requestHash !== requestHash) throw new SettingWriteError(409);
        return prior.result;
      }
      if (prior) await transaction.idempotency.delete({ where });

      await transaction.$queryRaw`SELECT 1 FROM pg_advisory_xact_lock(102717, 17)`;
      if (input.key === "privacy-policy" && input.public) {
        const { en, bn, version } = privacyPolicySchema.parse(input.value);
        if (!version) throw new SettingWriteError(409);

        const contentHash = createHash("sha256").update(JSON.stringify({ en, bn })).digest("hex");
        const seen = await transaction.privacyPolicyVersion.findUnique({ where: { version } });
        const current = await transaction.setting.findUnique({ where: { key: "privacy-policy" } });
        const previous = privacyPolicySchema.safeParse(current?.value);

        if (seen) {
          if (previous.data?.version !== version || seen.contentHash !== contentHash) {
            throw new SettingWriteError(409);
          }
        } else {
          await transaction.privacyPolicyVersion.create({ data: { version, contentHash } });
        }
      }

      const result = id
        ? await transaction.setting.update({ where: { id }, data: input, select: { id: true } })
        : await transaction.setting.create({ data: input, select: { id: true } });
      await recordStaffMutation(transaction, actor.userId, id ? "setting.update" : "setting.create", `settings/${result.id}`);
      await transaction.idempotency.create({
        data: { scope, key, requestHash, result, expiresAt: new Date(Date.now() + 24 * 60 * 60 * 1000) },
      });
      return result;
    });
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError) {
      if (error.code === "P2002") throw new SettingWriteError(409);
      if (error.code === "P2025") throw new SettingWriteError(404);
    }
    throw error;
  }
}
