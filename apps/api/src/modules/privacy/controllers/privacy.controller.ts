import type { RequestHandler } from "express";
import { z } from "zod";
import type { PrismaClient } from "../../../generated/prisma/client.ts";
import { consentPurposes, PrivacyRequestError, readPreferences, recordPreference } from "../services/consent.service.ts";

const errors = {
  400: { error: { code: "INVALID_INPUT", message: "Check request fields" } },
  403: { error: { code: "ACCESS_DENIED", message: "Access denied" } },
  409: { error: { code: "CONFLICT", message: "Refresh before retrying" } },
  503: { error: { code: "UNAVAILABLE", message: "Privacy preferences are unavailable" } },
};

const body = z.strictObject({
  granted: z.boolean(),
  policyVersion: z.string().min(1).max(60),
});

export function createPrivacyController(prisma: PrismaClient) {
  const getPreferences: RequestHandler = async (_request, response) => {
    try {
      response.json(await readPreferences(prisma, response.locals.customerUserId));
    } catch (error) {
      if (!(error instanceof PrivacyRequestError)) throw error;
      response.status(error.status).json(errors[error.status]);
    }
  };

  const updateConsent: RequestHandler = async (request, response) => {
    const purpose = z.enum(consentPurposes).safeParse(request.params.purpose);
    const preference = body.safeParse(request.body);
    if (!purpose.success || !preference.success) {
      response.status(400).json(errors[400]);
      return;
    }
    try {
      response.json(await recordPreference(prisma, response.locals.customerUserId, purpose.data, preference.data));
    } catch (error) {
      if (!(error instanceof PrivacyRequestError)) throw error;
      response.status(error.status).json(errors[error.status]);
    }
  };

  return { getPreferences, updateConsent };
}
