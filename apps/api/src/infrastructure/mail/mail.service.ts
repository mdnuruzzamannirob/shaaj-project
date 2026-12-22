import { readFileSync } from "node:fs";
import Handlebars from "handlebars";
import nodemailer from "nodemailer";

type AccountTemplate = "verify-email" | "reset-password";

function compile(name: AccountTemplate) {
  const template = readFileSync(new URL(`./templates/${name}.hbs`, import.meta.url), "utf8");
  return Handlebars.compile<{ link: string }>(template, { noEscape: true, strict: true });
}

const renderVerification = compile("verify-email");
const renderRecovery = compile("reset-password");

export function createAccountMailer(smtpUrl: string, from: string, webOrigin: string, adminOrigin?: string) {
  const transport = nodemailer.createTransport({
    url: smtpUrl,
    connectionTimeout: 10_000,
    socketTimeout: 30_000,
  });

  function link(origin: string, path: string, token: string): string {
    const destination = new URL(path, origin);
    destination.hash = new URLSearchParams({ token }).toString();
    return destination.href;
  }

  return {
    async sendVerification(email: string, token: string): Promise<void> {
      await transport.sendMail({
        from, to: email,
        subject: "Verify your SHAAJ email address",
        text: renderVerification({ link: link(webOrigin, "/bn/verify-email", token) }),
      });
    },

    async sendRecovery(email: string, token: string, accountKind: "CUSTOMER" | "STAFF"): Promise<void> {
      const origin = accountKind === "STAFF" ? adminOrigin : webOrigin;
      if (!origin) throw new Error("Staff recovery requires ADMIN_ORIGIN");
      const path = accountKind === "STAFF" ? "/reset-password" : "/bn/reset-password";

      await transport.sendMail({
        from, to: email,
        subject: "Reset your SHAAJ password",
        text: renderRecovery({ link: link(origin, path, token) }),
      });
    },
  };
}

export function createOrderNoticeMailer(smtpUrl: string, from: string, subject = "SHAAJ order update") {
  const transport = nodemailer.createTransport({
    url: smtpUrl, connectionTimeout: 10_000, greetingTimeout: 10_000, socketTimeout: 30_000,
  });
  return async (to: string, message: string) => {
    await transport.sendMail({ from, to, subject, text: message });
  };
}
