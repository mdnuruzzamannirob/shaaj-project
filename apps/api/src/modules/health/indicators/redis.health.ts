import { Redis } from "ioredis";

export async function checkRedis(connectionString: string): Promise<void> {
  const redis = new Redis(connectionString, {
    connectTimeout: 750,
    commandTimeout: 750,
    enableReadyCheck: false,
    lazyConnect: true,
    retryStrategy: () => null,
  });
  // Readiness handles rejected commands without logging the dependency address.
  redis.on("error", () => {});

  try {
    await redis.connect();
    if (await redis.ping() !== "PONG") throw new Error("Redis readiness check failed");
  } finally {
    redis.disconnect();
  }
}
