import { z } from "zod";

const instant = z.iso.datetime({ offset: true }).transform((value) => new Date(value));

export const bannerInput = z.strictObject({
  mediaId: z.uuid(),
  target: z.string().trim().max(240).regex(/^\/(?:[A-Za-z0-9_-]+(?:\/[A-Za-z0-9_-]+)*)?$/),
  position: z.int().positive(),
  startsAt: instant,
  endsAt: instant.nullable().default(null),
}).refine(({ startsAt, endsAt }) => !endsAt || startsAt < endsAt);
