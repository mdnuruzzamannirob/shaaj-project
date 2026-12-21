import { z } from "zod";
import { createRedxSandboxProvider } from "../integrations/shipping/redx/redx.provider.ts";
import { createPathaoSandboxProvider } from "../integrations/shipping/pathao/pathao.provider.ts";
import { createSteadfastProvider } from "../integrations/shipping/steadfast/steadfast.provider.ts";
const settings = z.object({
  PATHAO_CLIENT_ID: z.string().min(1),
  PATHAO_CLIENT_SECRET: z.string().min(1),
  PATHAO_USERNAME: z.string().min(1),
  PATHAO_PASSWORD: z.string().min(1),
  PATHAO_WAREHOUSE_STORES: z
    .string()
    .transform((value, context) => {
      try {
        return JSON.parse(value) as unknown;
      } catch {
        context.addIssue({
          code: "custom",
          message: "Invalid warehouse mapping",
        });
        return z.NEVER;
      }
    })
    .pipe(z.record(z.uuid(), z.int().positive()))
    .refine((value) => Object.keys(value).length > 0),
});
export function loadPathaoSandbox(env: NodeJS.ProcessEnv) {
  if (!env.PATHAO_SANDBOX_ENABLED || env.PATHAO_SANDBOX_ENABLED === "false")
    return undefined;
  const parsed = settings.safeParse(env);
  if (env.PATHAO_SANDBOX_ENABLED !== "true" || !parsed.success)
    throw new Error(
      "Configure valid Pathao sandbox credentials and warehouse/store mapping",
    );
  return createPathaoSandboxProvider({
    clientId: parsed.data.PATHAO_CLIENT_ID,
    clientSecret: parsed.data.PATHAO_CLIENT_SECRET,
    username: parsed.data.PATHAO_USERNAME,
    password: parsed.data.PATHAO_PASSWORD,
    stores: new Map(
      Object.entries(parsed.data.PATHAO_WAREHOUSE_STORES).map(([id, store]) => [
        id.toLowerCase(),
        store,
      ]),
    ),
  });
}

const steadfastSettings = z.object({
  STEADFAST_API_KEY: z.string().trim().min(1),
  STEADFAST_SECRET_KEY: z.string().trim().min(1),
  STEADFAST_WAREHOUSE_ID: z.uuid(),
});

export function loadSteadfast(env: NodeJS.ProcessEnv) {
  if (!env.STEADFAST_ENABLED || env.STEADFAST_ENABLED === "false")
    return undefined;
  const parsed = steadfastSettings.safeParse(env);
  if (env.STEADFAST_ENABLED !== "true" || !parsed.success)
    throw new Error("Configure Steadfast credentials and pickup warehouse");
  return createSteadfastProvider({
    apiKey: parsed.data.STEADFAST_API_KEY,
    secretKey: parsed.data.STEADFAST_SECRET_KEY,
    warehouseId: parsed.data.STEADFAST_WAREHOUSE_ID.toLowerCase(),
  });
}

export function loadRedxSandbox(env: NodeJS.ProcessEnv) {
  if (!env.REDX_SANDBOX_ENABLED || env.REDX_SANDBOX_ENABLED === "false") return undefined;
  const parsed = z.object({
    REDX_ACCESS_TOKEN: z.string().trim().regex(/^\S+$/),
    REDX_WAREHOUSE_STORES: settings.shape.PATHAO_WAREHOUSE_STORES,
  }).safeParse(env);
  if (env.REDX_SANDBOX_ENABLED !== "true" || !parsed.success) throw new Error("Configure REDX sandbox token and warehouse/store mapping");
  return createRedxSandboxProvider({
    token: parsed.data.REDX_ACCESS_TOKEN,
    stores: new Map(Object.entries(parsed.data.REDX_WAREHOUSE_STORES).map(([id, store]) => [id.toLowerCase(), store])),
  });
}
