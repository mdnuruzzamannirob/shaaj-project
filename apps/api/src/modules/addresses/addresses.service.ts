import { createHash } from "node:crypto";
import type { Prisma, PrismaClient } from "../../generated/prisma/client.ts";
import { activeLocationScope } from "../locations/locations.service.ts";
import type { AddressInput } from "./schemas/address.schema.ts";

type CustomerActor = { userId: string; sessionId: string };

export class AddressRequestError extends Error {
  readonly status: 400 | 403 | 404 | 409;

  constructor(status: 400 | 403 | 404 | 409) {
    super("Address request rejected");
    this.status = status;
  }
}

async function lockCustomer(transaction: Prisma.TransactionClient, actor: CustomerActor): Promise<string> {
  const [customer] = await transaction.$queryRaw<{ id: string }[]>`
    SELECT customers.id FROM customers
    JOIN users ON users.id = customers.user_id
    JOIN sessions ON sessions.user_id = users.id
    WHERE customers.user_id = ${actor.userId}::uuid AND sessions.id = ${actor.sessionId}::uuid
      AND sessions.revoked_at IS NULL AND sessions.expires_at > now()
      AND users.kind = 'CUSTOMER' AND users.status = 'ACTIVE'
    FOR UPDATE OF customers
  `;
  if (!customer) throw new AddressRequestError(403);
  return customer.id;
}

async function restoreDefault(
  transaction: Prisma.TransactionClient,
  customerId: string,
  kind: string,
  preferOtherThan?: string,
) {
  const existing = await transaction.address.findFirst({
    where: { customerId, kind, deletedAt: null, isDefault: true }, select: { id: true },
  });
  if (existing) return;

  const orderBy = [{ createdAt: "asc" }, { id: "asc" }] as const;
  const preferred = await transaction.address.findFirst({
    where: { customerId, kind, deletedAt: null, id: { not: preferOtherThan } },
    orderBy: [...orderBy],
    select: { id: true },
  });
  const fallback = preferred ?? (preferOtherThan
    ? await transaction.address.findFirst({
      where: { customerId, kind, deletedAt: null, id: preferOtherThan },
      select: { id: true },
    })
    : null);
  if (fallback) {
    await transaction.address.update({ where: { id: fallback.id }, data: { isDefault: true } });
  }
}

export async function listAddresses(prisma: PrismaClient, userId: string, page: number, limit: number) {
  const where = { customer: { userId }, deletedAt: null };
  const [total, items] = await prisma.$transaction([
    prisma.address.count({ where }),
    prisma.address.findMany({
      where,
      select: { id: true, locationId: true, recipient: true, phone: true, street: true, kind: true, isDefault: true },
      orderBy: [{ isDefault: "desc" }, { createdAt: "asc" }, { id: "asc" }],
      skip: (page - 1) * limit,
      take: limit,
    }),
  ]);
  return { items, page, limit, total };
}

export async function saveAddress(
  prisma: PrismaClient,
  actor: CustomerActor,
  key: string,
  input: AddressInput,
  id?: string,
) {
  return prisma.$transaction(async (transaction) => {
    const customerId = await lockCustomer(transaction, actor);
    const scope = `${customerId}:addresses:${id ?? "create"}`;
    const where = { scope_key: { scope, key } };
    const requestHash = createHash("sha256").update(JSON.stringify(input)).digest("hex");

    const prior = await transaction.idempotency.findUnique({ where });
    if (prior && prior.expiresAt > new Date()) {
      if (prior.requestHash !== requestHash) throw new AddressRequestError(409);
      return prior.result;
    }
    if (prior) await transaction.idempotency.delete({ where });

    const previous = id ? await transaction.address.findUnique({
      where: { id, customerId, deletedAt: null }, select: { kind: true, isDefault: true },
    }) : null;
    if (id && !previous) throw new AddressRequestError(404);

    const location = await transaction.location.findFirst({
      where: { ...activeLocationScope(), id: input.locationId, level: "upazila" },
      select: { id: true },
    });
    if (!location) throw new AddressRequestError(400);

    if (input.isDefault) {
      await transaction.address.updateMany({
        where: { customerId, kind: input.kind, deletedAt: null, isDefault: true, id: { not: id } },
        data: { isDefault: false },
      });
    }

    const result = id
      ? await transaction.address.update({ where: { id }, data: input, select: { id: true } })
      : await transaction.address.create({ data: { ...input, customerId }, select: { id: true } });

    const chooseOther = previous?.isDefault && previous.kind === input.kind && !input.isDefault;
    await restoreDefault(transaction, customerId, input.kind, chooseOther ? result.id : undefined);
    if (previous && previous.kind !== input.kind) {
      await restoreDefault(transaction, customerId, previous.kind);
    }

    await transaction.idempotency.create({
      data: { scope, key, requestHash, result, expiresAt: new Date(Date.now() + 24 * 60 * 60 * 1000) },
    });
    return result;
  });
}

export async function removeAddress(prisma: PrismaClient, actor: CustomerActor, id: string) {
  await prisma.$transaction(async (transaction) => {
    const customerId = await lockCustomer(transaction, actor);
    const address = await transaction.address.findUnique({
      where: { id, customerId }, select: { kind: true, deletedAt: true },
    });
    if (!address) throw new AddressRequestError(404);
    if (address.deletedAt) return;

    await transaction.address.update({ where: { id }, data: { deletedAt: new Date(), isDefault: false } });
    await restoreDefault(transaction, customerId, address.kind);
  });
}
