import type { AccountKind } from "../modules/auth/services/token.service.ts";

export interface SessionConfig {
  origins: ReadonlyMap<string, AccountKind>;
  key: Uint8Array;
  secureCookies: boolean;
}

export function loadSessionConfig(env: NodeJS.ProcessEnv): SessionConfig | undefined {
  if (!env.JWT_ACCESS_SECRET) return;
  const key = Buffer.from(env.JWT_ACCESS_SECRET);
  if (key.length < 32) throw new Error("JWT_ACCESS_SECRET must contain at least 32 bytes");

  const origins = new Map<string, AccountKind>();
  const secureCookies = env.NODE_ENV === "production";

  for (const [value, kind] of [[env.WEB_ORIGIN, "CUSTOMER"], [env.ADMIN_ORIGIN, "STAFF"]] as const) {
    if (!value) continue;
    const origin = new URL(value);
    if (origin.origin !== value || (origin.protocol !== "http:" && origin.protocol !== "https:")) {
      throw new Error(`Configure a valid ${kind.toLowerCase()} browser origin`);
    }
    if (secureCookies && origin.protocol !== "https:") {
      throw new Error("Production session origins must use HTTPS");
    }
    if (origins.has(value)) throw new Error("Customer and staff browser origins must be distinct");
    origins.set(value, kind);
  }

  return { origins, key, secureCookies };
}
