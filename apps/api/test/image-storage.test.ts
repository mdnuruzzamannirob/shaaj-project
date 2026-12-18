import assert from "node:assert/strict";
import { once } from "node:events";
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { test } from "node:test";
import { loadImageStorage } from "../src/infrastructure/storage/providers/s3-compatible.provider.ts";

test("the storage adapter puts WebP bytes in the configured bucket", async () => {
  const received: { method?: string; url?: string; type?: string; body?: Buffer } = {};
  const server = createServer(async (request, response) => {
    received.method = request.method;
    received.url = request.url?.split("?")[0];
    received.type = request.headers["content-type"];
    const chunks: Buffer[] = [];
    for await (const chunk of request) chunks.push(Buffer.from(chunk));
    received.body = Buffer.concat(chunks);
    response.writeHead(200, { ETag: '"fixture"' });
    response.end();
  }).listen(0, "127.0.0.1");
  try {
    await once(server, "listening");
    const { port } = server.address() as AddressInfo;
    const storage = loadImageStorage({
      S3_ENDPOINT: `http://127.0.0.1:${port}`, S3_FORCE_PATH_STYLE: "true",
      S3_BUCKET: "fixture-images", S3_PUBLIC_BASE_URL: "https://example.test/media",
      S3_ACCESS_KEY_ID: "fixture", S3_SECRET_ACCESS_KEY: "fixture",
    });
    assert.ok(storage);
    const key = "catalog/fixture/display.webp";
    const body = Buffer.from("fixture");
    await storage.putImage(key, body);
    assert.deepEqual(received, { method: "PUT", url: `/fixture-images/${key}`, type: "image/webp", body });
    assert.equal(storage.publicUrl(key), `https://example.test/media/${key}`);
  } finally {
    await new Promise<void>((resolve) => server.close(() => resolve()));
  }
});
