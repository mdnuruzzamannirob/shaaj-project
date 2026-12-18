import assert from "node:assert/strict";
import { once } from "node:events";
import type { AddressInfo } from "node:net";
import { test } from "node:test";
import express from "express";
import pino from "pino";
import { handleRequestError } from "../src/common/middleware/error.middleware.ts";
import { requestId } from "../src/common/middleware/request-id.middleware.ts";
import { createRequestLogger } from "../src/common/middleware/request-logger.middleware.ts";

test("request logging correlates errors without recording secrets, payloads or raw URL values", async () => {
  const lines: string[] = [];
  const logger = pino({}, { write: (line) => { lines.push(line); } });
  const app = express();
  app.use(requestId, createRequestLogger(logger), express.json());
  app.post("/examples/:id", () => {
    throw new Error("fixture-stack-value");
  });
  app.use(handleRequestError);

  const server = app.listen(0, "127.0.0.1");
  try {
    await once(server, "listening");
    const { port } = server.address() as AddressInfo;
    const response = await fetch(`http://127.0.0.1:${port}/examples/fixture-path?token=fixture-query`, {
      method: "POST",
      headers: {
        authorization: "Bearer fixture-token",
        cookie: "session=fixture-cookie",
        "x-request-id": "fixture-request-id",
        "content-type": "application/json",
      },
      body: JSON.stringify({ password: "fixture-password" }),
    });
    assert.equal(response.status, 500);
    assert.deepEqual(await response.json(), {
      error: { code: "INTERNAL_ERROR", message: "Request could not be completed" },
    });
    assert.equal(lines.length, 1);
    assert.doesNotMatch(lines[0], /fixture-/);
    const event = JSON.parse(lines[0]);
    assert.match(event.requestId, /^[a-f0-9-]{36}$/);
    assert.equal(event.requestId, response.headers.get("X-Request-Id"));
    assert.equal(event.route, "/examples/:id");
    assert.equal(event.status, 500);
  } finally {
    await new Promise<void>((resolve, reject) => {
      server.close((error) => (error ? reject(error) : resolve()));
    });
  }
});
