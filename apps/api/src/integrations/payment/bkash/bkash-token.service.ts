import { z } from "zod";
import { BkashRequestError, type createBkashClient } from "./bkash.client.ts";

const tokenResponse = z.object({
  id_token: z.string().min(1),
  refresh_token: z.string().min(1),
  expires_in: z.coerce.number().int().positive(),
});

export function createBkashTokenService(
  post: ReturnType<typeof createBkashClient>,
  credentials: { username: string; password: string; appKey: string; appSecret: string },
) {
  let token: { id: string; refresh: string; renewAt: number } | undefined;
  let request: Promise<string> | undefined;
  let calls: number[] = [];

  async function renew() {
    const now = Date.now();
    calls = calls.filter((call) => now - call < 3_600_000);
    if (calls.length >= 2) throw new BkashRequestError();
    calls.push(now);
    const headers = { username: credentials.username, password: credentials.password };
    const app = { app_key: credentials.appKey, app_secret: credentials.appSecret };
    const payload = token
      ? await post("auth/refresh-token", headers, { ...app, refresh_token: token.refresh })
      : await post("auth/grant-token", headers, app);
    const result = tokenResponse.safeParse(payload);
    if (!result.success) throw new BkashRequestError();
    token = {
      id: result.data.id_token,
      refresh: result.data.refresh_token,
      renewAt: Date.now() + Math.max(0, result.data.expires_in - 300) * 1000,
    };
    return token.id;
  }

  return function accessToken() {
    if (token && token.renewAt > Date.now()) return Promise.resolve(token.id);
    request ??= renew().catch((error: unknown) => {
      token = undefined;
      throw error;
    }).finally(() => { request = undefined; });
    return request;
  };
}
