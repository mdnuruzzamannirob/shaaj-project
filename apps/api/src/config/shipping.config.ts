import { z } from "zod";
import { createPathaoSandboxProvider } from "../integrations/shipping/pathao/pathao.provider.ts";
const settings = z.object({ PATHAO_CLIENT_ID: z.string().min(1), PATHAO_CLIENT_SECRET: z.string().min(1),
  PATHAO_USERNAME: z.string().min(1), PATHAO_PASSWORD: z.string().min(1),
  PATHAO_WAREHOUSE_STORES: z.string().transform((value, context) => {
    try { return JSON.parse(value) as unknown; } catch { context.addIssue({ code: "custom", message: "Invalid warehouse mapping" }); return z.NEVER; }
  }).pipe(z.record(z.uuid(), z.int().positive())).refine((value) => Object.keys(value).length > 0),
});
export function loadPathaoSandbox(env: NodeJS.ProcessEnv) {
  if (!env.PATHAO_SANDBOX_ENABLED || env.PATHAO_SANDBOX_ENABLED === "false") return undefined;
  const parsed = settings.safeParse(env);
  if (env.PATHAO_SANDBOX_ENABLED !== "true" || !parsed.success) throw new Error("Configure valid Pathao sandbox credentials and warehouse/store mapping");
  return createPathaoSandboxProvider({ clientId: parsed.data.PATHAO_CLIENT_ID, clientSecret: parsed.data.PATHAO_CLIENT_SECRET,
    username: parsed.data.PATHAO_USERNAME, password: parsed.data.PATHAO_PASSWORD,
    stores: new Map(Object.entries(parsed.data.PATHAO_WAREHOUSE_STORES).map(([id, store]) => [id.toLowerCase(), store])),
  });
}
