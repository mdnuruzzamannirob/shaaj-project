import { createHash } from "node:crypto";
import { Prisma, type PrismaClient } from "../../../generated/prisma/client.ts";
import { recordStaffMutation } from "../../audit/audit.service.ts";
import { postSettlementFee } from "../../finance/services/finance.service.ts";
import {
  claimDueCodStatement, findCodShipmentOrders, findCodStatement, insertCodStatement, lockCodShipmentOrders, lockCodStatement,
  lockCodStatementRetry, markCodLineUnmatched, matchCodLine, readCodMatchCandidates, saveCodBatchOutcome,
} from "../repositories/cod-settlements.repository.ts";
import { findReconciliationSession, findSettlementRetry, saveSettlementRetry } from "../repositories/payment-settlements.repository.ts";
import type { CodStatementInput } from "../schemas/record-cod-settlement.schema.ts";
import { PaymentReconciliationError } from "./payment-reconciliation.service.ts";

function amounts(input: { gross: string; fee: string; net: string }) {
  const gross = BigInt(input.gross);
  const fee = BigInt(input.fee);
  const net = BigInt(input.net);
  if (gross !== fee + net) throw new PaymentReconciliationError(409);
  return { gross, fee, net };
}

export async function recordCodStatement(
  prisma: PrismaClient, actor: { userId: string; sessionId: string }, key: string, input: CodStatementInput,
) {
  const scope = `cod-statement:${actor.userId}`;
  const requestHash = createHash("sha256").update(JSON.stringify(input)).digest("hex");
  const header = amounts(input);
  const lines = input.lines.map((line) => ({ tracking: line.tracking, ...amounts(line), status: "unmatched" }));
  const totals = lines.reduce((sum, line) => ({
    gross: sum.gross + line.gross, fee: sum.fee + line.fee, net: sum.net + line.net,
  }), { gross: 0n, fee: 0n, net: 0n });
  if (totals.gross !== header.gross || totals.fee !== header.fee || totals.net !== header.net) {
    throw new PaymentReconciliationError(409);
  }
  try {
    return await prisma.$transaction(async (tx) => {
      await lockCodStatementRetry(tx, scope, key);
      if (!await findReconciliationSession(tx, actor)) throw new PaymentReconciliationError(403);
      const prior = await findSettlementRetry(tx, scope, key);
      if (prior && prior.expiresAt > new Date()) {
        if (prior.requestHash !== requestHash) throw new PaymentReconciliationError(409);
        return prior.result;
      }
      const result = await insertCodStatement(tx, {
        carrier: input.carrier, reference: input.reference, statementDate: new Date(input.statementDate),
        ...header, status: "pending", lines: { create: lines },
      });
      await recordStaffMutation(tx, actor.userId, "cod-statement.record", `cod-settlements/${result.id}`);
      await saveSettlementRetry(tx, { scope, key, requestHash, result, expiresAt: new Date(Date.now() + 86_400_000) });
      return result;
    });
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") throw new PaymentReconciliationError(409);
    throw error;
  }
}

type Candidate = Awaited<ReturnType<typeof readCodMatchCandidates>>[number];

function matchCandidate(shipment: Candidate | undefined, gross: bigint, statementStart: Date) {
  if (!shipment) return { reason: "tracking_not_found" } as const;
  if (shipment.exchanges.length) return { reason: "replacement_shipment" } as const;
  if (shipment.status !== "delivered" || !shipment.deliveredAt || shipment.order.status !== "delivered") {
    return { reason: "delivery_unverified" } as const;
  }
  if (shipment.deliveredAt.getTime() >= statementStart.getTime() + 86_400_000) {
    return { reason: "delivery_after_statement" } as const;
  }
  const [payment] = shipment.order.payments;
  if (shipment.order.paymentMethod !== "cod" || shipment.order.payments.length !== 1 || payment.currency !== "BDT") {
    return { reason: "cod_payment_unavailable" } as const;
  }
  if (payment.codBatchLine) return { reason: "payment_already_matched" } as const;
  if (payment.amount !== gross || shipment.order.total !== gross) return { reason: "amount_mismatch" } as const;
  const recordCollection = payment.status === "pending" && payment.collectedAt === null;
  if (!recordCollection && (payment.status !== "paid" || !payment.collectedAt)) {
    return { reason: "payment_not_collectible" } as const;
  }
  if (payment.collectedAt && payment.collectedAt.getTime() >= statementStart.getTime() + 86_400_000) {
    return { reason: "collection_after_statement" } as const;
  }
  return {
    match: {
      shipmentId: shipment.id,
      paymentId: payment.id,
      collectedAt: payment.collectedAt ?? new Date(Math.max(shipment.deliveredAt.getTime(), statementStart.getTime())),
      recordCollection,
    },
  } as const;
}

export async function reconcileCodStatement(
  prisma: PrismaClient, actor: { userId: string; sessionId: string }, id: string, key: string,
) {
  const scope = `cod-statement-reconcile:${actor.userId}:${id}`;
  return prisma.$transaction(async (tx) => {
    await lockCodStatement(tx, id);
    if (!await findReconciliationSession(tx, actor)) throw new PaymentReconciliationError(403);
    const prior = await findSettlementRetry(tx, scope, key);
    if (prior && prior.expiresAt > new Date()) return prior.result;
    const batch = await findCodStatement(tx, id);
    if (!batch) throw new PaymentReconciliationError(404);
    if (batch.status === "reconciled") return { id, status: batch.status, matched: batch.lines.length, unmatched: 0 };
    const result = await matchLockedStatement(tx, batch, new Date(), false, async () => {
      if (!await findReconciliationSession(tx, actor)) throw new PaymentReconciliationError(403);
    });
    await recordStaffMutation(tx, actor.userId, "cod-statement.reconcile", `cod-settlements/${id}`);
    await saveSettlementRetry(tx, { scope, key, requestHash: id, result, expiresAt: new Date(Date.now() + 86_400_000) });
    return result;
  }, { timeout: 20_000 });
}

const retryDelayMs = 15 * 60_000;
const maxScheduledAttempts = 12;

async function matchLockedStatement(
  tx: Prisma.TransactionClient, batch: NonNullable<Awaited<ReturnType<typeof findCodStatement>>>,
  now: Date, scheduled: boolean, authorize?: () => Promise<void>,
) {
  const open = batch.lines.filter((line) => line.status === "unmatched");
  const tracking = open.map((line) => line.tracking);
  const orders = await findCodShipmentOrders(tx, batch.carrier, tracking);
  const lockedOrders = [...new Set(orders.map(({ orderId }) => orderId))];
  if (lockedOrders.length) {
    await lockCodShipmentOrders(tx, lockedOrders);
    await authorize?.();
  }
  const candidates = await readCodMatchCandidates(tx, batch.carrier, tracking);
  const locked = new Set(lockedOrders);
  const byTracking = new Map(candidates.filter(({ orderId }) => locked.has(orderId)).map((shipment) => [shipment.tracking, shipment]));
  const statementStart = new Date(batch.statementDate.toISOString().slice(0, 10) + "T00:00:00+06:00");
  if (statementStart > now) throw new PaymentReconciliationError(409);
  const claimed = new Set<string>();
  let matched = batch.lines.length - open.length;
  for (const line of open) {
    const result = matchCandidate(byTracking.get(line.tracking), line.gross, statementStart);
    if (!result.match) {
      await markCodLineUnmatched(tx, line.id, result.reason);
    } else if (claimed.has(result.match.paymentId)) {
      await markCodLineUnmatched(tx, line.id, "payment_already_matched");
    } else {
      await matchCodLine(tx, line.id, result.match);
      await postSettlementFee(tx, "cod-batch-line", line.id, line.fee, statementStart);
      claimed.add(result.match.paymentId);
      matched++;
    }
  }
  const unmatched = batch.lines.length - matched;
  const scheduledAttempts = batch.scheduledAttempts + Number(scheduled);
  const nextReconcileAt = unmatched && scheduledAttempts < maxScheduledAttempts
    ? new Date(now.getTime() + retryDelayMs) : null;
  const { status } = await saveCodBatchOutcome(tx, batch.id, {
    status: unmatched ? "partial" : "reconciled", lastReconciledAt: now, nextReconcileAt, scheduledAttempts,
  });
  return { id: batch.id, status, matched, unmatched };
}

export function reconcileNextDueCodStatement(prisma: PrismaClient, now: Date) {
  return prisma.$transaction(async (tx) => {
    const id = await claimDueCodStatement(tx, now, maxScheduledAttempts);
    if (!id) return null;
    const batch = await findCodStatement(tx, id);
    if (!batch) throw new Error("Claimed COD statement missing");
    return matchLockedStatement(tx, batch, now, true);
  }, { timeout: 20_000 });
}
