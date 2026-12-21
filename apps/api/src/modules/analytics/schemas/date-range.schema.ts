import { z } from "zod";

const date = z.iso.date().refine((value) => !value.startsWith("0000"));
export const reportDateRange = z.strictObject({ from: date, to: date }).refine(({ from, to }) => from <= to);
