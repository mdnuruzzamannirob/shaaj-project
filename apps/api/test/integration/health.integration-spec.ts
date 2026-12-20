import { randomBytes } from "node:crypto";
import { once } from "node:events";
import type { AddressInfo } from "node:net";
import { expect, test, vi } from "vitest";
import { createApp } from "../../src/app.ts";
import type { ReadinessConfig } from "../../src/modules/health/health.routes.ts";

const databaseUrl = process.env.TEST_DATABASE_URL;
const redisUrl = process.env.TEST_REDIS_URL;
if (!databaseUrl || new URL(databaseUrl).pathname !== "/shaaj_test" || !redisUrl) {
  throw new Error("Health tests require the isolated PostgreSQL and Redis services");
}

const token = randomBytes(32).toString("base64url");
const authorization = `Bearer ${token}`;

async function probe(config: ReadinessConfig, check: (base: string) => Promise<void>) {
  const server = createApp(undefined, undefined, undefined, config).listen(0, "127.0.0.1");
  try {
    await once(server, "listening");
    await check(`http://127.0.0.1:${(server.address() as AddressInfo).port}/api/v1/health`);
  } finally {
    await new Promise<void>((resolve, reject) => {
      server.close((error) => (error ? reject(error) : resolve()));
    });
  }
}

test("liveness is public while readiness requires a monitor token", async () => {
  await probe({ databaseUrl, redisUrl, token }, async (base) => {
    const live = await fetch(base);
    expect(live.status).toBe(200);
    expect(await live.json()).toEqual({ ok: true });

    const denied = await fetch(`${base}/ready`, { headers: { authorization: "Bearer invalid" } });
    expect(denied.status).toBe(403);
    expect(await denied.json()).toMatchObject({ error: { code: "ACCESS_DENIED" } });

    const ready = await fetch(`${base}/ready`, { headers: { authorization } });
    expect(ready.status).toBe(200);
    expect(ready.headers.get("cache-control")).toBe("no-store");
    expect(await ready.json()).toEqual({ ok: true });
  });
});

test.each([
  { databaseUrl: "postgresql://fixture:fixture@127.0.0.1:1/shaaj_test", redisUrl },
  { databaseUrl, redisUrl: "redis://127.0.0.1:1" },
  { databaseUrl },
])("unavailable dependencies return generic readiness errors and leave liveness healthy", async (dependencies) => {
  await probe({ ...dependencies, token }, async (base) => {
    const ready = await fetch(`${base}/ready`, { headers: { authorization } });
    expect(ready.status).toBe(503);
    expect(await ready.json()).toEqual({ error: { code: "UNAVAILABLE", message: "Service unavailable" } });

    const live = await fetch(base);
    expect(live.status).toBe(200);
    expect(await live.json()).toEqual({ ok: true });
  });
});

test("an unreachable readiness dependency does not emit its address in Redis logs", async () => {
  const log = vi.spyOn(console, "error").mockImplementation(() => {});
  try {
    await probe({ databaseUrl, redisUrl: "redis://127.0.0.1:1", token }, async (base) => {
      const ready = await fetch(`${base}/ready`, { headers: { authorization } });
      expect(ready.status).toBe(503);
      await ready.json();
    });
    expect(log).not.toHaveBeenCalled();
  } finally {
    log.mockRestore();
  }
});
