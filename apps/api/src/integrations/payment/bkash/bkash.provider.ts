import { z } from "zod";
import { BkashRequestError, createBkashClient } from "./bkash.client.ts";
import { createBkashTokenService } from "./bkash-token.service.ts";

const createResponse = z.object({
  paymentId: z.string().min(1).max(255),
  bkashURL: z.url().refine((value) => {
    const url = new URL(value);
    return url.origin === "https://sandbox.payment.bkash.com" && !url.username && !url.password;
  }),
  amount: z.string().regex(/^\d+(\.\d{1,2})?$/),
  currency: z.literal("BDT"),
  merchantInvoiceNumber: z.string(),
  transactionStatus: z.literal("Initiated"),
});

export function createBkashProvider(
  settings: { username: string; password: string; appKey: string; appSecret: string; callbackUrl: string },
  send: typeof fetch = fetch,
) {
  const post = createBkashClient(send);
  const accessToken = createBkashTokenService(post, settings);
  return {
    accessToken,
    async openCheckout(order: { id: string; number: string; amount: bigint }, token: string) {
      const amount = `${order.amount / 100n}.${String(order.amount % 100n).padStart(2, "0")}`;
      const result = createResponse.safeParse(await post("payment/create", {
        Authorization: token, "X-App-Key": settings.appKey,
      }, {
        payerReference: order.id, callbackURL: settings.callbackUrl, amount,
        currency: "BDT", intent: "sale", merchantInvoiceNumber: order.number,
      }));
      if (!result.success) throw new BkashRequestError();
      const [whole, fractional = ""] = result.data.amount.split(".");
      if (BigInt(whole) * 100n + BigInt(fractional.padEnd(2, "0")) !== order.amount ||
          result.data.merchantInvoiceNumber !== order.number) throw new BkashRequestError();
      return { reference: result.data.paymentId, url: result.data.bkashURL };
    },
  };
}

export type BkashProvider = ReturnType<typeof createBkashProvider>;
