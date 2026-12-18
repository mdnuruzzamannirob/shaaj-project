import assert from "node:assert/strict";
import type { AddressInfo } from "node:net";
import { once } from "node:events";
import { test } from "node:test";
import { createApp } from "../src/app.ts";

test("the Express scaffold responds to an unknown route", async () => {
  const server = createApp().listen(0, "127.0.0.1");

  try {
    await once(server, "listening");
    const { port } = server.address() as AddressInfo;
    const response = await fetch(`http://127.0.0.1:${port}/missing`);
    assert.equal(response.status, 404);
    assert.match(response.headers.get("x-request-id") ?? "", /^[a-f0-9-]{36}$/);
    assert.equal(response.headers.has("x-powered-by"), false);
    await response.body?.cancel();
  } finally {
    await new Promise<void>((resolve, reject) => {
      server.close((error) => (error ? reject(error) : resolve()));
    });
  }
});
