import { once } from "node:events";
import type { Server } from "node:http";
import type { AddressInfo } from "node:net";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createApp } from "../../src/app.ts";

describe("OpenAPI documentation routes", () => {
  let server: Server;
  let origin: string;

  beforeAll(async () => {
    server = createApp().listen(0, "127.0.0.1");
    await once(server, "listening");
    const address = server.address() as AddressInfo;
    origin = `http://127.0.0.1:${address.port}`;
  });

  afterAll(async () => {
    if (!server) return;
    await new Promise<void>((resolve, reject) => {
      server.close((error) => (error ? reject(error) : resolve()));
    });
  });

  it("serves the generated OpenAPI document", async () => {
    const response = await fetch(`${origin}/api/v1/openapi.json`);
    const document = await response.json();

    expect(response.status).toBe(200);
    expect(response.headers.get("content-type")).toContain("application/json");
    expect(response.headers.get("cache-control")).toContain("max-age=300");
    expect(document.openapi).toBe("3.1.0");
    expect(document.paths["/products"]).toHaveProperty("get");
    expect(document.components.securitySchemes.customerSession.name).toBe(
      "shaaj_customer_access",
    );
    expect(document.paths["/admin/users"].get.security).toEqual([
      { staffSession: [] },
    ]);
    expect(document.paths["/health/ready"].get.security).toEqual([
      { readinessBearer: [] },
    ]);
  });

  it("renders the local Swagger UI", async () => {
    const response = await fetch(`${origin}/api/v1/docs/`);
    const html = await response.text();

    expect(response.status).toBe(200);
    expect(response.headers.get("content-type")).toContain("text/html");
    expect(html).toContain("swagger-ui");

    const initResponse = await fetch(
      `${origin}/api/v1/docs/swagger-ui-init.js`,
    );
    const initScript = await initResponse.text();
    expect(initResponse.status).toBe(200);
    expect(initScript).toContain("/products");
    const styleResponse = await fetch(`${origin}/api/v1/docs/swagger-ui.css`);
    expect(styleResponse.status).toBe(200);
  });
});
