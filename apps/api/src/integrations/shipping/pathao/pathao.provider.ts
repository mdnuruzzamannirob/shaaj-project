import { z } from "zod";
import type { PathaoBooking, PathaoGateway } from "../../../modules/shipping/interfaces/shipping-provider.interface.ts";
import { createPathaoClient, PathaoRequestError } from "./pathao.client.ts";
import { createPathaoTokenService } from "./pathao-token.service.ts";
const result = z.object({ type: z.literal("success"), code: z.literal(200), data: z.object({
  consignment_id: z.string().regex(/^[A-Za-z0-9_-]{1,100}$/), merchant_order_id: z.string(), order_status: z.string().min(1).max(100),
}) });
export function createPathaoSandboxProvider(settings: {
  clientId: string; clientSecret: string; username: string; password: string; stores: ReadonlyMap<string, number>;
}, send: typeof fetch = fetch): PathaoGateway {
  const request = createPathaoClient(send);
  const tokens = createPathaoTokenService(request, settings);
  const authenticated = async (path: string, method: "GET" | "POST", body?: object) => {
    try { return await request(path, method, body, await tokens.accessToken()); }
    catch (error) {
      if (error instanceof PathaoRequestError && error.unauthorized) {
        tokens.invalidate();
        if (method === "GET") return request(path, method, body, await tokens.accessToken());
      }
      throw error;
    }
  };
  return {
    stores: settings.stores,
    async book(input: PathaoBooking) {
      const storeId = settings.stores.get(input.warehouseId);
      if (!storeId || input.codPaisa < 0n || input.codPaisa % 100n !== 0n || input.codPaisa / 100n > BigInt(Number.MAX_SAFE_INTEGER)) throw new PathaoRequestError();
      const response = result.safeParse(await authenticated("/aladdin/api/v1/orders", "POST", {
        store_id: storeId, merchant_order_id: input.reference, recipient_name: input.recipient.name,
        recipient_phone: input.recipient.phone.replace(/^\+88/, ""), recipient_address: input.recipient.address,
        recipient_city: input.cityId, recipient_zone: input.zoneId, ...(input.areaId ? { recipient_area: input.areaId } : {}),
        delivery_type: 48, item_type: 2, item_quantity: input.units, item_weight: input.weight,
        amount_to_collect: Number(input.codPaisa / 100n), item_description: "Clothing",
      }));
      if (!response.success || response.data.data.merchant_order_id !== input.reference) throw new PathaoRequestError(true);
      return { tracking: response.data.data.consignment_id, reference: input.reference, status: response.data.data.order_status };
    },
    async track(tracking: string, reference: string) {
      const response = result.safeParse(await authenticated(`/aladdin/api/v1/orders/${encodeURIComponent(tracking)}/info`, "GET"));
      if (!response.success || response.data.data.consignment_id !== tracking || response.data.data.merchant_order_id !== reference) throw new PathaoRequestError();
      return { tracking, reference, status: response.data.data.order_status };
    },
  };
}
