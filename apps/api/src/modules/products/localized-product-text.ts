import { z } from "zod";

const localized = z.object({ en: z.string().optional(), bn: z.string().optional() });
type Locale = "en" | "bn";

export function localizedProductText(value: unknown, locale: Locale): string {
  const result = localized.safeParse(value);
  return result.data?.[locale] || result.data?.en || result.data?.bn || "";
}
