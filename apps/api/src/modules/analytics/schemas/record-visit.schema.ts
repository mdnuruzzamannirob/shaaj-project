import { z } from "zod";

export const visitKey = z.uuidv4().transform((key) => key.toLowerCase());
export const recordVisitInput = z.strictObject({ visitKey });
