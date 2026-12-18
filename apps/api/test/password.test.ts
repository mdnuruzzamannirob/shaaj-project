import assert from "node:assert/strict";
import { test } from "node:test";
import { verify } from "@node-rs/argon2";
import { hashPassword } from "../src/modules/auth/services/password.service.ts";

test("passwords are hashed with Argon2id and a fresh salt", async () => {
  const password = "test-only passphrase for hashing";
  const [first, second] = await Promise.all([
    hashPassword(password),
    hashPassword(password),
  ]);

  assert.match(first, /^\$argon2id\$v=19\$m=19456,t=2,p=1\$/);
  assert.notEqual(first, second);
  assert.equal(await verify(first, password), true);
  assert.equal(await verify(first, "a different test passphrase"), false);
});
