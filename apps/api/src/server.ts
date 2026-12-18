import { createApp } from "./app.ts";
import { loadSessionConfig } from "./config/jwt.config.ts";
import { createPrismaClient } from "./infrastructure/database/prisma.service.ts";

import { createVerificationSender } from "./infrastructure/mail/mail.service.ts";

const databaseUrl = process.env.DATABASE_URL;
const prisma = databaseUrl ? createPrismaClient(databaseUrl) : undefined;
const { SMTP_URL, MAIL_FROM, WEB_ORIGIN } = process.env;
const sendVerification = SMTP_URL && MAIL_FROM && WEB_ORIGIN
  ? createVerificationSender(SMTP_URL, MAIL_FROM, WEB_ORIGIN)
  : undefined;
const app = createApp(prisma, sendVerification, loadSessionConfig(process.env), {
  token: process.env.READINESS_TOKEN,
  databaseUrl,
  redisUrl: process.env.REDIS_URL,
});
const port = Number(process.env.PORT ?? 4000);

app.listen(port, () => {
  console.info(`API listening on port ${port}`);
});
