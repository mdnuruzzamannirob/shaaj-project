import { z } from "zod";

export function choiceKey(value: string): string {
  return value.normalize("NFC").trim().toLowerCase();
}

export const attributeChoice = z.string().trim().min(1).max(64).transform((value) => value.normalize("NFC"));
export const attributeName = z.enum(["size", "color"]);
export const attributeChoices = z.array(attributeChoice).min(1).max(200)
  .refine((choices) => new Set(choices.map(choiceKey)).size === choices.length);
export const attributeInput = z.strictObject({ name: attributeName, choices: attributeChoices });
