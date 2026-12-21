import type { RequestHandler } from "express";
import type { PrismaClient } from "../../../generated/prisma/client.ts";
import { orderIdempotencyKey } from "../../orders/schemas/cancel-order.schema.ts";
import { settlementResponse, staffPaymentResponse } from "../dto/payment-response.dto.ts";
import { findStaffPayment, listStaffPayments } from "../repositories/payments.repository.ts";
import { listOnlineSettlements } from "../repositories/payment-settlements.repository.ts";
import { filterPayments, filterSettlements, paymentId } from "../schemas/filter-payments.schema.ts";
import { recordSettlementInput } from "../schemas/record-settlement.schema.ts";
import { PaymentReconciliationError, recordOnlineSettlement } from "../services/payment-reconciliation.service.ts";

const errors = {
  400: { error: { code: "INVALID_INPUT", message: "Check request fields" } },
  403: { error: { code: "ACCESS_DENIED", message: "Access denied" } },
  404: { error: { code: "NOT_FOUND", message: "Record unavailable" } },
  409: { error: { code: "CONFLICT", message: "Refresh before retrying" } },
};

export function createAdminPaymentsController(prisma: PrismaClient) {
  const list: RequestHandler = async (request, response) => {
    const query = filterPayments.safeParse(request.query);
    if (!query.success) { response.status(400).json(errors[400]); return; }
    const result = await listStaffPayments(prisma, query.data);
    response.json({ ...result, items: result.items.map(staffPaymentResponse) });
  };
  const detail: RequestHandler = async (request, response) => {
    const id = paymentId.safeParse(request.params.id);
    if (!id.success) { response.status(400).json(errors[400]); return; }
    const payment = await findStaffPayment(prisma, id.data);
    if (!payment) { response.status(404).json(errors[404]); return; }
    response.json(staffPaymentResponse(payment));
  };
  const settlements: RequestHandler = async (request, response) => {
    const query = filterSettlements.safeParse(request.query);
    if (!query.success) { response.status(400).json(errors[400]); return; }
    const result = await listOnlineSettlements(prisma, query.data);
    response.json({ ...result, items: result.items.map(settlementResponse) });
  };
  const recordSettlement: RequestHandler = async (request, response) => {
    const id = paymentId.safeParse(request.params.id);
    const key = orderIdempotencyKey.safeParse(request.get("Idempotency-Key"));
    const input = recordSettlementInput.safeParse(request.body);
    if (!id.success || !key.success || !input.success) { response.status(400).json(errors[400]); return; }
    try {
      const actor = response.locals.staffActor as { userId: string; sessionId: string };
      response.json(await recordOnlineSettlement(prisma, actor, id.data, key.data, input.data));
    } catch (error) {
      if (!(error instanceof PaymentReconciliationError)) throw error;
      response.status(error.status).json(errors[error.status]);
    }
  };
  return { list, detail, settlements, recordSettlement };
}
