import { z } from "zod";
import { PathaoRequestError, type createPathaoClient } from "./pathao.client.ts";
const tokenResponse = z.object({ access_token: z.string().min(1).max(8192), token_type: z.literal("Bearer"),
  expires_in: z.coerce.number().pipe(z.int().positive().max(31_536_000)) });
export function createPathaoTokenService(request: ReturnType<typeof createPathaoClient>,
  credentials: { clientId: string; clientSecret: string; username: string; password: string }) {
  let saved: { token: string; expiresAt: number } | undefined;
  let pending: Promise<string> | undefined;
  const accessToken = async () => {
    if (saved && saved.expiresAt > Date.now()) return saved.token;
    pending ??= (async () => {
      const result = tokenResponse.safeParse(await request("/aladdin/api/v1/issue-token", "POST", {
        client_id: credentials.clientId, client_secret: credentials.clientSecret,
        username: credentials.username, password: credentials.password, grant_type: "password",
      }));
      if (!result.success) throw new PathaoRequestError();
      saved = { token: result.data.access_token, expiresAt: Date.now() + Math.max(0, result.data.expires_in - 30) * 1000 };
      return saved.token;
    })();
    try { return await pending; } finally { pending = undefined; }
  };
  return { accessToken, invalidate: () => { saved = undefined; } };
}
