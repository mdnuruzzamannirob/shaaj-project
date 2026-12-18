import { randomUUID } from "node:crypto";
import { Redis } from "ioredis";
import { expect, test } from "vitest";
import { testUser } from "../fixtures/users.fixture.ts";

test("Redis can read a namespaced fixture with a short expiry", async () => {
  const connectionString = process.env.TEST_REDIS_URL;
  if (!connectionString) {
    throw new Error("TEST_REDIS_URL must point to the isolated Redis service");
  }

  const redis = new Redis(connectionString, {
    connectTimeout: 3000,
    lazyConnect: true,
    retryStrategy: () => null,
  });
  const key = `shaaj:test:${randomUUID()}`;

  try {
    await redis.connect();
    await redis.set(key, testUser.email, "EX", 60);
    expect(await redis.get(key)).toBe(testUser.email);
    expect(await redis.ttl(key)).toBeGreaterThan(0);
  } finally {
    try {
      if (redis.status === "ready") await redis.del(key);
    } finally {
      redis.disconnect();
    }
  }
});
