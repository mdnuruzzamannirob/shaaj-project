import { createHash } from "node:crypto";
import { Prisma, type PrismaClient } from "../../../generated/prisma/client.ts";
import { recordStaffMutation } from "../../audit/audit.service.ts";
import { insertCodStatement, lockCodStatementRetry } from "../repositories/cod-settlements.repository.ts";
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
