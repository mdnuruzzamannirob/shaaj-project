import type { RequestHandler } from "express";
import type { PrismaClient } from "../../../generated/prisma/client.ts";
import type { BkashProvider } from "../../../integrations/payment/bkash/bkash.provider.ts";
import type { SslcommerzProvider } from "../../../integrations/payment/sslcommerz/sslcommerz.provider.ts";
import { bkashCallback, sslcommerzIpn } from "../schemas/verify-payment.schema.ts";
import { verifyBkashCallback, verifySslcommerzIpn } from "../services/payment-verification.service.ts";

const errors = {
  400: { error: { code: "INVALID_INPUT", message: "Check request fields" } },
  403: { error: { code: "ACCESS_DENIED", message: "Access denied" } },
  409: { error: { code: "CONFLICT", message: "Payment requires review" } },
  503: { error: { code: "UNAVAILABLE", message: "Verification unavailable" } },
};

export function createBkashCallbackController(prisma: PrismaClient, provider: BkashProvider): RequestHandler {
  return async (request, response) => {
    response.set("Cache-Control", "no-store");
    response.set("Referrer-Policy", "no-referrer");
    const input = bkashCallback.safeParse(request.query);
    if (!input.success) {
      response.status(400).json(errors[400]);
      return;
    }
    const { paymentID, status, signature } = input.data;
    const result = status === "success" ? await verifyBkashCallback(prisma, provider, paymentID, signature) : 200;
    if (result === 200) response.json({ message: "Request accepted" });
    else response.status(result).json(errors[result]);
  };
}

export function createSslcommerzIpnController(prisma: PrismaClient, provider: SslcommerzProvider): RequestHandler {
  return async (request, response) => {
    response.set("Cache-Control", "no-store");
    const input = sslcommerzIpn.safeParse(request.body);
    if (!input.success) {
      response.status(400).json(errors[400]);
      return;
    }
    const result = await verifySslcommerzIpn(prisma, provider, input.data.tran_id, input.data.val_id);
    if (result === 200) response.json({ message: "Request accepted" });
    else response.status(result).json(errors[result]);
  };
}
