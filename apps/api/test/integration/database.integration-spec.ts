import { Client } from "pg";
import { expect, test } from "vitest";
import { testUser } from "../fixtures/users.fixture.ts";

test("PostgreSQL can store and read a synthetic user fixture", async () => {
  const connectionString = process.env.TEST_DATABASE_URL;
  if (!connectionString || new URL(connectionString).pathname !== "/shaaj_test") {
    throw new Error("TEST_DATABASE_URL must point to the shaaj_test database");
  }

  const client = new Client({ connectionString, connectionTimeoutMillis: 3000 });

  try {
    await client.connect();
    await client.query("CREATE TEMP TABLE fixture_users (email TEXT PRIMARY KEY)");
    await client.query("INSERT INTO fixture_users (email) VALUES ($1)", [testUser.email]);
    const result = await client.query("SELECT email FROM fixture_users");
    expect(result.rows).toEqual([testUser]);
  } finally {
    await client.end();
  }
});
