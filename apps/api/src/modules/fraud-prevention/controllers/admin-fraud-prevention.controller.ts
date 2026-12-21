import type { RequestHandler } from "express";
import type { PrismaClient } from "../../../generated/prisma/client.ts";
import { orderIdempotencyKey } from "../../orders/schemas/cancel-order.schema.ts";
import { riskReviewResponse } from "../dto/risk-review-response.dto.ts";
import { findRiskAssessment, listRiskAssessments } from "../repositories/risk-reviews.repository.ts";
import { filterRiskReviews } from "../schemas/filter-risk-reviews.schema.ts";
import { reviewRiskInput } from "../schemas/review-risk.schema.ts";
import { decideOrderRisk, RiskReviewError } from "../services/risk-review.service.ts";
import { listRiskRules } from "../repositories/risk-rules.repository.ts";
import { filterRiskRules } from "../schemas/filter-risk-rules.schema.ts";
import { createRiskRuleInput, riskRuleId, updateRiskRuleInput } from "../schemas/update-risk-rule.schema.ts";
import { activateRiskRule, createRiskRule, RiskRuleError } from "../services/fraud-prevention.service.ts";

const errors = {
  400: { error: { code: "INVALID_INPUT", message: "Check request fields" } },
  403: { error: { code: "ACCESS_DENIED", message: "Access denied" } },
  404: { error: { code: "NOT_FOUND", message: "Record unavailable" } },
  409: { error: { code: "CONFLICT", message: "Refresh before retrying" } },
};
export function createRiskRulesController(prisma: PrismaClient) {
  const list: RequestHandler = async (request, response) => {
    const input = filterRiskRules.safeParse(request.query);
    if (!input.success) { response.status(400).json(errors[400]); return; }
    response.json(await listRiskRules(prisma, input.data));
  };
  const create: RequestHandler = async (request, response) => {
    const input = createRiskRuleInput.safeParse(request.body);
    const key = orderIdempotencyKey.safeParse(request.get("Idempotency-Key"));
    if (!input.success || !key.success) { response.status(400).json(errors[400]); return; }
    try {
      response.json(await createRiskRule(prisma, response.locals.staffActor, key.data, input.data));
    } catch (error) {
      if (!(error instanceof RiskRuleError)) throw error;
      response.status(error.status).json(errors[error.status]);
    }
  };
  const update: RequestHandler = async (request, response) => {
    const input = updateRiskRuleInput.safeParse(request.body);
    const id = riskRuleId.safeParse(request.params.id);
    const key = orderIdempotencyKey.safeParse(request.get("Idempotency-Key"));
    if (!input.success || !id.success || !key.success) { response.status(400).json(errors[400]); return; }
    try {
      response.json(await activateRiskRule(prisma, response.locals.staffActor, key.data, id.data, input.data.active));
    } catch (error) {
      if (!(error instanceof RiskRuleError)) throw error;
      response.status(error.status).json(errors[error.status]);
    }
  };
  const reviews: RequestHandler = async (request, response) => {
    const query = filterRiskReviews.safeParse(request.query);
    if (!query.success) { response.status(400).json(errors[400]); return; }
    const result = await listRiskAssessments(prisma, query.data);
    response.json({ ...result, items: result.items.map(riskReviewResponse) });
  };
  const review: RequestHandler = async (request, response) => {
    const id = riskRuleId.safeParse(request.params.id);
    if (!id.success) { response.status(400).json(errors[400]); return; }
    const result = await findRiskAssessment(prisma, id.data);
    if (!result) { response.status(404).json(errors[404]); return; }
    response.json(riskReviewResponse(result));
  };
  const decide: RequestHandler = async (request, response) => {
    const id = riskRuleId.safeParse(request.params.id);
    const input = reviewRiskInput.safeParse(request.body);
    const key = orderIdempotencyKey.safeParse(request.get("Idempotency-Key"));
    if (!id.success || !input.success || !key.success) { response.status(400).json(errors[400]); return; }
    try {
      response.json(await decideOrderRisk(prisma, response.locals.staffActor, id.data, key.data, input.data));
    } catch (error) {
      if (!(error instanceof RiskReviewError)) throw error;
      response.status(error.status).json(errors[error.status]);
    }
  };
  return { list, create, update, reviews, review, decide };
}
