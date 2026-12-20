import { loadCheckoutPolicy } from "./config/checkout.config.ts";
import { loadImageStorage } from "./infrastructure/storage/providers/s3-compatible.provider.ts";
import { createApp } from "./app.ts";
import { logger } from "./config/logger.config.ts";
import { loadSessionConfig } from "./config/jwt.config.ts";
import { createPrismaClient } from "./infrastructure/database/prisma.service.ts";

import { createAccountMailer } from "./infrastructure/mail/mail.service.ts";

const databaseUrl = process.env.DATABASE_URL;
const prisma = databaseUrl ? createPrismaClient(databaseUrl) : undefined;
const { SMTP_URL, MAIL_FROM, WEB_ORIGIN, ADMIN_ORIGIN } = process.env;
const sendVerification = SMTP_URL && MAIL_FROM && WEB_ORIGIN
  ? createAccountMailer(SMTP_URL, MAIL_FROM, WEB_ORIGIN, ADMIN_ORIGIN).sendVerification
  : undefined;
const verificationSecret = process.env.EMAIL_VERIFICATION_SECRET;
const verificationKey = verificationSecret ? Buffer.from(verificationSecret) : undefined;
if (verificationKey && verificationKey.length < 32) {
  throw new Error("EMAIL_VERIFICATION_SECRET must contain at least 32 bytes");
}
const verificationDelivery = verificationKey ? { key: verificationKey, send: sendVerification } : undefined;

const app = createApp(prisma, verificationDelivery, loadSessionConfig(process.env), {
  token: process.env.READINESS_TOKEN,
  databaseUrl,
  redisUrl: process.env.REDIS_URL,
}, loadImageStorage(process.env), loadCheckoutPolicy(process.env));
const port = Number(process.env.PORT ?? 4000);

app.listen(port, () => {
  logger.info({ port }, "API listening");
});
