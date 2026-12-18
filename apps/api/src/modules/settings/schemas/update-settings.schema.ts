import { z } from "zod";

const localizedText = z.strictObject({
  en: z.string().trim().min(1).max(16_000),
  bn: z.string().trim().min(1).max(16_000),
});

export const privacyPolicySchema = localizedText.extend({
  version: z.string().trim().regex(/^[A-Za-z0-9][A-Za-z0-9._-]{0,59}$/).optional(),
});

export const publicSettings = {
  "store-name": z.strictObject({
    en: z.string().trim().min(1).max(120),
    bn: z.string().trim().min(1).max(120),
  }),
  "support-contact": z.strictObject({
    email: z.email().max(254),
    phone: z.string().regex(/^\+8801[3-9]\d{8}$/),
  }),
  "shipping-policy": localizedText,
  "return-policy": localizedText,
  "privacy-policy": privacyPolicySchema,
  "terms-and-conditions": localizedText,
};

const privateSettings = {
  "default-notification-channels": z.strictObject({ email: z.boolean(), sms: z.boolean() }),
};
const publicKeys = Object.keys(publicSettings);
const settings = { ...publicSettings, ...privateSettings };

export const settingSchema = z.strictObject({
  key: z.literal(Object.keys(settings) as (keyof typeof settings)[]),
  value: z.unknown(),
  public: z.boolean(),
}).transform((input, context) => {
  const parsed = settings[input.key].safeParse(input.value);
  const needsVersion = input.public && input.key === "privacy-policy";
  if (
    !parsed.success ||
    (input.public && !publicKeys.includes(input.key)) ||
    (needsVersion && !privacyPolicySchema.safeParse(input.value).data?.version)
  ) {
    context.addIssue({ code: "custom", message: "Invalid setting value or visibility", path: ["value"] });
    return z.NEVER;
  }
  return { ...input, value: parsed.data };
});

export type SettingInput = z.infer<typeof settingSchema>;
