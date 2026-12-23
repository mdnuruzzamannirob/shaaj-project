import { spawnSync } from "node:child_process";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const generator = resolve(
  dirname(fileURLToPath(import.meta.url)),
  "generate-api-docs.mjs",
);
const result = spawnSync(process.execPath, [generator, "openapi"], {
  stdio: "inherit",
});

if (result.error) throw result.error;
process.exitCode = result.status ?? 1;
