import { z } from "zod";
import { cancelOrderInput } from "./cancel-order.schema.ts";

export const updateOrderStatusInput = cancelOrderInput.extend({ action: z.enum(["cancel", "pack"]) });
