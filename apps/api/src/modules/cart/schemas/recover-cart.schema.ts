import { z } from "zod";
import { guestProofPattern } from "../cart-merge.service.ts";

export const recoverCartInput = z.strictObject({ token: z.string().regex(guestProofPattern) });
