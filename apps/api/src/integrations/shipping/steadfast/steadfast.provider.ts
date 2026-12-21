import { z } from "zod";
import type { SteadfastGateway } from "../../../modules/shipping/interfaces/shipping-provider.interface.ts";
import {
  createSteadfastClient,
  SteadfastRequestError,
} from "./steadfast.client.ts";

const providerStatus = z
  .string()
  .trim()
  .min(1)
  .max(100)
  .regex(/^[a-z0-9_]+$/i);
const booking = z.object({
  status: z.literal(200),
  consignment: z.object({
    invoice: z.string(),
    consignment_id: z.int().positive(),
    tracking_code: z.string().min(1),
    status: providerStatus,
  }),
});
const tracking = z.object({
  status: z.literal(200),
  delivery_status: providerStatus,
});

export function createSteadfastProvider(
  settings: { apiKey: string; secretKey: string; warehouseId: string },
  send: typeof fetch = fetch,
): SteadfastGateway {
  const request = createSteadfastClient(settings, send);
  return {
    warehouseId: settings.warehouseId,
    async book(input) {
      if (
        input.warehouseId !== settings.warehouseId ||
        input.codPaisa < 0n ||
        input.codPaisa % 100n !== 0n ||
        input.codPaisa / 100n > BigInt(Number.MAX_SAFE_INTEGER)
      ) {
        throw new SteadfastRequestError(false);
      }
      const response = booking.safeParse(
        await request("create_order", {
          invoice: input.reference,
          recipient_name: input.recipient.name,
          recipient_phone: input.recipient.phone.replace(/^\+88/, ""),
          recipient_address: input.recipient.address,
          cod_amount: Number(input.codPaisa / 100n),
        }),
      );
      if (
        !response.success ||
        response.data.consignment.invoice !== input.reference
      )
        throw new SteadfastRequestError(true);
      return {
        tracking: input.reference,
        reference: input.reference,
        status: response.data.consignment.status,
      };
    },
    async track(invoice, reference) {
      if (invoice !== reference || !z.uuid().safeParse(invoice).success)
        throw new SteadfastRequestError(false);
      const response = tracking.safeParse(
        await request(`status_by_invoice/${encodeURIComponent(invoice)}`),
      );
      if (!response.success)
        throw new SteadfastRequestError(false);
      return {
        tracking: invoice,
        reference,
        status: response.data.delivery_status,
      };
    },
  };
}
