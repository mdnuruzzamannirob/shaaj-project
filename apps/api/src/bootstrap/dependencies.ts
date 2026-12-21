import { createApp } from "../app.ts";
import { loadCheckoutPolicy } from "../config/checkout.config.ts";
import { loadSessionConfig } from "../config/jwt.config.ts";
import {
  loadBkashSandbox,
  loadSslcommerzSandbox,
} from "../config/payment.config.ts";
import { loadPathaoSandbox, loadRedxSandbox, loadSteadfast } from "../config/shipping.config.ts";
import { createPrismaClient } from "../infrastructure/database/prisma.service.ts";
import { createAccountMailer } from "../infrastructure/mail/mail.service.ts";
import { loadImageStorage } from "../infrastructure/storage/providers/s3-compatible.provider.ts";

export function createHttpDependencies(env: NodeJS.ProcessEnv) {
  const databaseUrl = env.DATABASE_URL;
  const prisma = databaseUrl ? createPrismaClient(databaseUrl) : undefined;
  const { SMTP_URL, MAIL_FROM, WEB_ORIGIN, ADMIN_ORIGIN } = env;
  const sendVerification =
    SMTP_URL && MAIL_FROM && WEB_ORIGIN
      ? createAccountMailer(SMTP_URL, MAIL_FROM, WEB_ORIGIN, ADMIN_ORIGIN)
          .sendVerification
      : undefined;
  const verificationSecret = env.EMAIL_VERIFICATION_SECRET;
  const verificationKey = verificationSecret
    ? Buffer.from(verificationSecret)
    : undefined;
  if (verificationKey && verificationKey.length < 32) {
    throw new Error("EMAIL_VERIFICATION_SECRET must contain at least 32 bytes");
  }
  const verificationDelivery = verificationKey
    ? { key: verificationKey, send: sendVerification }
    : undefined;

  const checkoutPolicy = loadCheckoutPolicy(env);
  const bkash = loadBkashSandbox(env);
  const sslcommerz = loadSslcommerzSandbox(env);
  const app = createApp(
    prisma,
    verificationDelivery,
    loadSessionConfig(env),
    { token: env.READINESS_TOKEN, databaseUrl, redisUrl: env.REDIS_URL },
    loadImageStorage(env),
    checkoutPolicy && {
      ...checkoutPolicy,
      bkashHoldSeconds: bkash?.holdSeconds,
      sslcommerzHoldSeconds: sslcommerz?.holdSeconds,
    },
    { bkash: bkash?.provider, sslcommerz: sslcommerz?.provider },
    { pathao: loadPathaoSandbox(env), steadfast: loadSteadfast(env), redx: loadRedxSandbox(env) },
  );
  return { app, prisma };
}
