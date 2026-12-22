import { z } from "zod";

export const dataRequestKind = z.enum(["access", "deletion"]);
export const createDataRequestSchema = z.strictObject({ kind: dataRequestKind });
export const privacyId = z.uuid();
export const privacyRequestKey = z.string().trim().min(1).max(128).regex(/^[!-~]+$/);
