import { z } from "zod";
import type { RedxGateway } from "../../../modules/shipping/interfaces/shipping-provider.interface.ts";
import { createRedxClient, RedxRequestError } from "./redx.client.ts";

const trackingId = z.string().regex(/^[a-zA-Z0-9_-]{1,100}$/);
const created = z.object({ tracking_id: trackingId });
const parcelInfo = z.object({ parcel: z.object({
  tracking_id: trackingId,
  merchant_invoice_id: z.string(),
  status: z.string().regex(/^[a-zA-Z0-9_-]{1,100}$/),
}) });

export function createRedxSandboxProvider(settings: { token: string; stores: ReadonlyMap<string, number> },
  send: typeof fetch = fetch): RedxGateway {
  const request = createRedxClient(settings.token, send);
  const track: RedxGateway["track"] = async (tracking, reference) => {
    if (!trackingId.safeParse(tracking).success) throw new RedxRequestError(false);
    const info = parcelInfo.safeParse(await request(`parcel/info/${encodeURIComponent(tracking)}`));
    if (!info.success || info.data.parcel.tracking_id !== tracking || info.data.parcel.merchant_invoice_id !== reference) {
      throw new RedxRequestError(false);
    }
    return { tracking, reference, status: info.data.parcel.status };
  };
  return {
    stores: settings.stores,
    track,
    async book(input) {
      const store = settings.stores.get(input.warehouseId);
      if (!store || input.codPaisa < 0n || input.codPaisa % 100n !== 0n || input.codPaisa / 100n > BigInt(Number.MAX_SAFE_INTEGER)) {
        throw new RedxRequestError(false);
      }
      const result = created.safeParse(await request("parcel", {
        pickup_store_id: store,
        merchant_invoice_id: input.reference,
        customer_name: input.recipient.name,
        customer_phone: input.recipient.phone.replace(/^\+88/, ""),
        customer_address: input.recipient.address,
        delivery_area: input.area,
        delivery_area_id: input.areaId,
        cash_collection_amount: String(input.codPaisa / 100n),
        parcel_weight: String(input.weightGrams),
        value: String(input.declaredValueTaka),
      }));
      if (!result.success) throw new RedxRequestError(true);
      try {
        return await track(result.data.tracking_id, input.reference);
      } catch {
        throw new RedxRequestError(true);
      }
    },
  };
}
