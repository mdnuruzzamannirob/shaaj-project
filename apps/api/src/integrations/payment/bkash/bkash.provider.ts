import { createHash } from "node:crypto";
import { z } from "zod";
import { BkashRequestError, createBkashClient } from "./bkash.client.ts";
import { createBkashTokenService } from "./bkash-token.service.ts";

const paisa = z.string().regex(/^\d{1,18}(\.\d{1,2})?$/).transform((value) => {
  const [whole, fractional = ""] = value.split(".");
  return BigInt(whole) * 100n + BigInt(fractional.padEnd(2, "0"));
});

const createResponse = z.object({
  paymentId: z.string().min(1).max(255),
  bkashURL: z.url().refine((value) => {
    const url = new URL(value);
    return url.origin === "https://sandbox.payment.bkash.com" && !url.username && !url.password;
  }),
  successCallbackURL: z.url(),
  amount: paisa,
  currency: z.literal("BDT"),
  merchantInvoiceNumber: z.string(),
  transactionStatus: z.literal("Initiated"),
});

const paymentState = z.object({ paymentId: z.string(), transactionStatus: z.string() });
const completedPayment = paymentState.extend({
  transactionStatus: z.literal("Completed"),
  trxId: z.string().min(1).max(255),
  amount: paisa,
  currency: z.string(),
  intent: z.literal("sale"),
  merchantInvoiceNumber: z.string().optional(),
  merchantInvoice: z.string().optional(),
}).transform((result) => ({
  reference: result.paymentId, transactionReference: result.trxId, amount: result.amount,
  currency: result.currency, invoice: result.merchantInvoiceNumber ?? result.merchantInvoice,
}));

export type BkashCompletedPayment = z.output<typeof completedPayment>;

export function createBkashProvider(
  settings: { username: string; password: string; appKey: string; appSecret: string; callbackUrl: string },
  send: typeof fetch = fetch,
) {
  const post = createBkashClient(send);
  const accessToken = createBkashTokenService(post, settings);
  const callback = new URL(settings.callbackUrl);
  const paymentRequest = async (path: "payment/execute" | "query/payment", reference: string, token: string) => {
    const payload = await post(path, { Authorization: token, "X-App-Key": settings.appKey }, { paymentId: reference });
    const state = paymentState.safeParse(payload);
    if (!state.success) throw new BkashRequestError();
    if (state.data.transactionStatus !== "Completed" && state.data.paymentId === reference) return null;
    const payment = completedPayment.safeParse(payload);
    if (!payment.success) throw new BkashRequestError();
    return payment.data;
  };
  return {
    accessToken,
    executePayment: (reference: string, token: string) => paymentRequest("payment/execute", reference, token),
    queryPayment: (reference: string, token: string) => paymentRequest("query/payment", reference, token),
    async openCheckout(order: { id: string; number: string; amount: bigint }, token: string) {
      const amount = `${order.amount / 100n}.${String(order.amount % 100n).padStart(2, "0")}`;
      const result = createResponse.safeParse(await post("payment/create", {
        Authorization: token, "X-App-Key": settings.appKey,
      }, {
        payerReference: order.id, callbackURL: settings.callbackUrl, amount,
        currency: "BDT", intent: "sale", merchantInvoiceNumber: order.number,
      }));
      if (!result.success) throw new BkashRequestError();
      if (result.data.amount !== order.amount ||
          result.data.merchantInvoiceNumber !== order.number) throw new BkashRequestError();
      const success = new URL(result.data.successCallbackURL);
      const signature = success.searchParams.get("signature");
      if (success.origin !== callback.origin || success.pathname !== callback.pathname ||
          success.searchParams.get("paymentID") !== result.data.paymentId ||
          success.searchParams.get("status") !== "success" || !signature || signature.length > 1024) {
        throw new BkashRequestError();
      }
      const callbackProof = createHash("sha256").update(signature).digest("hex");
      return { reference: result.data.paymentId, url: result.data.bkashURL, callbackProof };
    },
  };
}

export type BkashProvider = ReturnType<typeof createBkashProvider>;
