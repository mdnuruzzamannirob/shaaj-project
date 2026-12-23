import { existsSync, readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const moduleDirectory = dirname(fileURLToPath(import.meta.url));
const builtDocumentPath = resolve(moduleDirectory, "openapi/openapi.json");
const sourceDocumentPath = resolve(
  moduleDirectory,
  "../../docs/openapi/openapi.json",
);
const documentPath = existsSync(builtDocumentPath)
  ? builtDocumentPath
  : sourceDocumentPath;

export const openApiDocument = JSON.parse(readFileSync(documentPath, "utf8"));
