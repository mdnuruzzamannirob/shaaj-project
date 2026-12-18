import nodemailer from "nodemailer";
import type { SendVerification } from "../../modules/auth/services/email-verification.service.ts";

export function createVerificationSender(
  smtpUrl: string,
  from: string,
  webOrigin: string,
): SendVerification {
  const transport = nodemailer.createTransport({
    url: smtpUrl,
    connectionTimeout: 10_000,
    socketTimeout: 30_000,
  });

  return async (email, token) => {
    const link = new URL("/bn/verify-email", webOrigin);
    link.hash = new URLSearchParams({ token }).toString();
    await transport.sendMail({
      from,
      to: email,
      subject: "Verify your SHAAJ email address",
      text: `Use this link within 24 hours to verify your email:\n${link.href}`,
    });
  };
}
