import { z } from "zod";

export const bangladeshMobile = z.string().trim().regex(/^(?:\+880|0)1[3-9]\d{8}$/).transform(
  (phone) => (phone.startsWith("+880") ? phone : `+88${phone}`),
);
