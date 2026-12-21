import { z } from "zod";
import { createSslcommerzClient } from "./sslcommerz.client.ts";
import { isSslcommerzAmount, type SslcommerzBilling } from "./sslcommerz.types.ts";

const hostedOrigins = new Set(["https://sandbox.sslcommerz.com", "https://sandbox-gw.sslcommerz.com"]);
const responseSchema = z.object({
  status: z.literal("SUCCESS"),
  sessionkey: z.string().trim().min(1).max(50),
  GatewayPageURL: z.url().refine((value) => {
    const url = new URL(value);
    return hostedOrigins.has(url.origin) && !url.username && !url.password;
  }),
});
const amountInPaisa = z.string().regex(/^\d{1,10}(\.\d{1,2})?$/).transform((amount) => {
  const [whole, fractional = ""] = amount.split(".");
  return BigInt(whole) * 100n + BigInt(fractional.padEnd(2, "0"));
});
const validationStatus = z.object({ status: z.string() });
const validatedPayment = z.object({
  status: z.enum(["VALID", "VALIDATED"]),
  APIConnect: z.literal("DONE"),
  tran_id: z.string().min(1).max(30),
  val_id: z.string().min(1).max(50),
  bank_tran_id: z.string().min(1).max(80),
  amount: amountInPaisa,
  currency: z.string(),
  currency_amount: amountInPaisa,
  currency_type: z.string(),
  risk_level: z.union([z.literal(0), z.literal(1), z.literal("0"), z.literal("1")]),
});

export function createSslcommerzProvider(
  settings: { storeId: string; password: string; successUrl: string; failUrl: string; cancelUrl: string; ipnUrl: string },
  send: typeof fetch = fetch,
) {
  const client = createSslcommerzClient(send);
  return {
    async openCheckout(order: { reference: string; amount: bigint; quantity: number }, billing: SslcommerzBilling) {
      if (!isSslcommerzAmount(order.amount)) throw new Error("SSLCommerz payment is outside the supported range");
      const amount = `${order.amount / 100n}.${String(order.amount % 100n).padStart(2, "0")}`;
      const result = responseSchema.safeParse(await client.postSession(new URLSearchParams({
        store_id: settings.storeId, store_passwd: settings.password, total_amount: amount, currency: "BDT",
        tran_id: order.reference, success_url: settings.successUrl, fail_url: settings.failUrl,
        cancel_url: settings.cancelUrl, ipn_url: settings.ipnUrl,
        cus_name: billing.name, cus_email: billing.email, cus_add1: billing.address, cus_city: billing.city,
        cus_postcode: billing.postcode, cus_phone: billing.phone, cus_country: "Bangladesh",
        shipping_method: "Courier", num_of_item: String(order.quantity),
        product_name: "SHAAJ apparel", product_category: "Clothing", product_profile: "physical-goods",
      })));
      if (!result.success) throw new Error("SSLCommerz sandbox response could not be validated");
      return { reference: order.reference, gatewaySessionKey: result.data.sessionkey, url: result.data.GatewayPageURL };
    },
    async verifyPayment(validationId: string) {
      const response = await client.validatePayment(new URLSearchParams({
        val_id: validationId, store_id: settings.storeId, store_passwd: settings.password, format: "json",
      }));
      if (validationStatus.safeParse(response).data?.status === "INVALID_TRANSACTION") return null;
      const result = validatedPayment.safeParse(response);
      if (!result.success) throw new Error("SSLCommerz validation response could not be verified");
      const payment = result.data;
      return {
        reference: payment.tran_id, validationId: payment.val_id, transactionReference: payment.bank_tran_id,
        amount: payment.amount, currency: payment.currency, originalAmount: payment.currency_amount,
        originalCurrency: payment.currency_type, flagged: String(payment.risk_level) === "1",
      };
    },
  };
}

export type SslcommerzProvider = ReturnType<typeof createSslcommerzProvider>;
