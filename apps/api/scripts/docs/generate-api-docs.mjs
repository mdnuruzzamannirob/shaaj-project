import { mkdir, readFile, writeFile } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { openApiSchemas } from "../../src/docs/openapi.schemas.ts";
import { openApiSecuritySchemes } from "../../src/docs/openapi.security.ts";

const scriptDirectory = dirname(fileURLToPath(import.meta.url));
const repositoryRoot = resolve(scriptDirectory, "../../../..");
const contractPath = resolve(repositoryRoot, "docs/07_api_documentation.md");
const openApiPath = resolve(
  repositoryRoot,
  "apps/api/docs/openapi/openapi.json",
);
const collectionPath = resolve(
  repositoryRoot,
  "apps/api/docs/postman/SHAAJ.postman_collection.json",
);

const contract = await readFile(contractPath, "utf8");
const operations = parseContract(contract);

if (operations.length === 0) {
  throw new Error(`No API operations found in ${contractPath}`);
}

const openApi = createOpenApi(operations);
const collection = createPostmanCollection(operations);
const outputMode = process.argv[2] ?? "all";

if (!["all", "openapi", "postman"].includes(outputMode)) {
  throw new Error("Output mode must be all, openapi, or postman.");
}
if (outputMode !== "postman") await writeJson(openApiPath, openApi);
if (outputMode !== "openapi") await writeJson(collectionPath, collection);
console.log(
  `Generated ${operations.length} operations in ${outputMode === "all" ? "OpenAPI and Postman artifacts" : `${outputMode} artifact`}.`,
);

function parseContract(markdown) {
  const summaryStart = markdown.indexOf("## 3. Endpoint Summary");
  const summaryEnd = markdown.indexOf("## 4. Endpoint Detail", summaryStart);
  if (summaryStart < 0 || summaryEnd < 0) {
    throw new Error(
      "Could not find the endpoint summary and detail sections in DOC-07.",
    );
  }

  const summaries = [];
  for (const line of markdown.slice(summaryStart, summaryEnd).split("\n")) {
    if (!line.startsWith("|")) continue;
    const cells = line
      .split("|")
      .slice(1, -1)
      .map((cell) => cell.trim());
    if (cells.length !== 7 || cells[0] === "Module" || /^[- ]+$/.test(cells[0]))
      continue;

    const [, method, path, auth, role, purpose, featureId] = cells;
    const anchor = purpose.match(/#(api-\d+)/i)?.[1];
    if (!anchor) continue;
    summaries.push({
      module: cells[0],
      method: method.toLowerCase(),
      path: normalizePath(path),
      auth,
      role,
      summary: purpose.replace(/\[([^\]]+)\]\([^)]*\)/g, "$1"),
      featureId,
      anchor: anchor.toLowerCase(),
    });
  }

  const details = new Map();
  const detailStart = markdown.indexOf("## 4. Endpoint Detail", summaryEnd);
  const section = markdown.slice(detailStart);
  const headings = [...section.matchAll(/^### (API-\d+)\s*$/gm)];
  for (let index = 0; index < headings.length; index += 1) {
    const heading = headings[index];
    const end = headings[index + 1]?.index ?? section.length;
    details.set(heading[1].toLowerCase(), section.slice(heading.index, end));
  }

  const missing = [...new Set(summaries.map(({ anchor }) => anchor))].filter(
    (anchor) => !details.has(anchor),
  );
  if (missing.length > 0) {
    throw new Error(`Missing endpoint details for: ${missing.join(", ")}`);
  }

  return summaries.map((summary) => {
    const detail = details.get(summary.anchor);
    const signature = detail.match(
      /\*\*`(GET|POST|PUT|PATCH|DELETE)\s+([^`]+)`\*\*/i,
    );
    const matchesSummary =
      signature &&
      signature[1].toLowerCase() === summary.method &&
      normalizePath(signature[2]) === summary.path;
    if (matchesSummary) return { ...summary, detail };

    const secondary = detail
      .split("\n")
      .find((line) =>
        line.includes(`\`${summary.method.toUpperCase()} ${summary.path}\``),
      );
    const validationRule = detail.match(
      /^- \*\*Validation rules\*\*\s*(?:\u2014|-)\s*(.+)$/m,
    )?.[1];
    const getBehavior =
      summary.method === "get"
        ? validationRule?.match(/GET returns.*$/)?.[0]
        : undefined;
    if (!secondary && !getBehavior) {
      throw new Error(
        `No matching endpoint detail for ${summary.method.toUpperCase()} ${summary.path} (${summary.anchor}).`,
      );
    }
    const behavior = secondary
      ? secondary.match(/^- \*\*[^*]+\*\*\s*(?:\u2014|-)\s*(.+)$/)?.[1]
      : getBehavior;
    return {
      ...summary,
      detail: `### ${summary.anchor.toUpperCase()}\n**\`${summary.method.toUpperCase()} ${summary.path}\`** - ${summary.summary}\n- **Validation rules** - ${behavior ?? secondary.trim()}`,
    };
  });
}

function normalizePath(path) {
  return (
    path
      .replaceAll("`", "")
      .replace(/\{([^}]+)\}/g, "{$1}")
      .replace(/\/$/, "") || "/"
  );
}

function createOpenApi(operations) {
  const paths = {};
  const tags = new Map();

  for (const operation of operations) {
    const detail = parseDetail(operation.detail);
    const parameters = [
      ...detail.parameters,
      ...pathParameters(operation.path),
      ...mutationHeaders(operation, detail),
    ];
    tags.set(operation.module, { name: operation.module });
    paths[operation.path] ??= {};
    paths[operation.path][operation.method] = {
      operationId: `${operation.anchor.replace("-", "")}_${operation.method}`,
      tags: [operation.module],
      summary: operation.summary,
      description: [
        `**Authentication:** ${operation.auth}; **required role:** ${operation.role}.`,
        `**Feature:** ${operation.featureId}. See [${operation.anchor.toUpperCase()}](../../../docs/07_api_documentation.md#${operation.anchor}) for the complete contract.`,
        detail.validation ? `\n**Validation:** ${detail.validation}` : "",
        detail.idempotency ? `\n**Idempotency:** ${detail.idempotency}` : "",
      ]
        .filter(Boolean)
        .join("\n\n"),
      ...(parameters.length > 0 ? { parameters } : {}),
      ...(detail.requestExample !== undefined
        ? {
            requestBody: {
              required: true,
              content: {
                "application/json": {
                  schema: schemaFromExample(detail.requestExample),
                  example: detail.requestExample,
                },
              },
            },
          }
        : {}),
      responses: createResponses(detail),
      ...(securityFor(operation) ? { security: securityFor(operation) } : {}),
      "x-authentication": { auth: operation.auth, role: operation.role },
      "x-feature-id": operation.featureId,
    };
  }

  return {
    openapi: "3.1.0",
    info: {
      title: "SHAAJ Extended API",
      version: "1.0.0",
      description:
        "Generated from docs/07_api_documentation.md. Browser mutations require X-CSRF-Token. Monetary examples use integer paisa unless the contract states otherwise.",
    },
    servers: [
      { url: "http://localhost:4000/api/v1", description: "Local development" },
    ],
    tags: [...tags.values()].sort((left, right) =>
      left.name.localeCompare(right.name),
    ),
    paths,
    components: {
      schemas: openApiSchemas,
      securitySchemes: openApiSecuritySchemes,
    },
  };
}

function securityFor(operation) {
  if (operation.auth === "Staff session") return [{ staffSession: [] }];
  if (operation.auth === "Refresh cookie") {
    return [{ customerRefresh: [] }, { staffRefresh: [] }];
  }
  if (operation.auth === "Service identity") return [{ readinessBearer: [] }];
  if (operation.auth === "Session") {
    return operation.role === "Customer"
      ? [{ customerSession: [] }]
      : [{ customerSession: [] }, { staffSession: [] }];
  }
  if (operation.auth === "Session or guest proof") {
    const guestScheme =
      operation.path.startsWith("/cart") ||
      operation.path.startsWith("/checkout") ||
      operation.path === "/orders" ||
      operation.path === "/payments/init"
        ? "guestCartProof"
        : "guestOrderReceipt";
    return [{ customerSession: [] }, { [guestScheme]: [] }];
  }
  return undefined;
}

function mutationHeaders(operation, detail) {
  if (["get", "head", "options"].includes(operation.method)) return [];
  const headers = [];
  if (operation.auth !== "No" && operation.auth !== "Verified provider") {
    headers.push({
      name: "X-CSRF-Token",
      in: "header",
      required: true,
      description:
        "Browser CSRF proof from GET /auth/csrf or the current session response.",
      schema: { type: "string" },
    });
  }
  if (detail.idempotency?.includes("Idempotency-Key")) {
    headers.push({
      name: "Idempotency-Key",
      in: "header",
      required: true,
      description: "Stable key for safe retries of this write operation.",
      schema: { type: "string", minLength: 1, maxLength: 100 },
    });
  }
  return headers;
}

function parseDetail(section) {
  const parameters = [];
  const queryText = section.match(
    /^- \*\*Query parameters\*\*\s*(?:\u2014|-)\s*(.+)$/m,
  )?.[1];
  if (queryText && !/^none\.?$/i.test(queryText.trim())) {
    for (const name of queryText
      .split(",")
      .map((value) => value.trim())
      .filter(Boolean)) {
      parameters.push({
        name: name.replaceAll("`", ""),
        in: "query",
        required: false,
        schema: { type: "string" },
      });
    }
  }

  const requestBlock = section.match(
    /\*\*Request body\*\*[\s\S]*?```json\s*([\s\S]*?)```/i,
  );
  const responseBlock = section.match(
    /\*\*Success response \(\d+\)\*\*[\s\S]*?```json\s*([\s\S]*?)```/i,
  );
  const inlineSuccess = section.match(
    /\*\*Success response \(\d+\)\*\*\s*(?:\u2014|-)\s*(.+)$/m,
  )?.[1];
  const validation = section.match(
    /^- \*\*Validation rules\*\*\s*(?:\u2014|-)\s*(.+)$/m,
  )?.[1];
  const idempotency = section.match(/^- \*\*Idempotent\?\*\*\s*(.+)$/m)?.[1];
  return {
    parameters,
    requestExample: parseJson(requestBlock?.[1]),
    responseExample:
      parseJson(responseBlock?.[1]) ?? parseInlineJson(inlineSuccess),
    validation,
    idempotency,
    errors: parseErrors(section),
  };
}

function pathParameters(path) {
  return [...path.matchAll(/\{([^}]+)\}/g)].map(([, name]) => ({
    name,
    in: "path",
    required: true,
    schema: { type: "string" },
  }));
}

function parseErrors(section) {
  const errorsStart = section.indexOf("**Errors**");
  if (errorsStart < 0) return [];
  return section
    .slice(errorsStart)
    .split("\n")
    .map((line) => line.match(/^\|\s*(\d{3})\s*\|\s*([^|]+)\s*\|/))
    .filter(Boolean)
    .map(([, status, code]) => ({ status, code: code.trim() }));
}

function createResponses(detail) {
  const responses = {
    200: {
      description: "Successful response",
      content: {
        "application/json": {
          schema:
            detail.responseExample === undefined
              ? { type: "object", additionalProperties: true }
              : schemaFromExample(detail.responseExample),
          ...(detail.responseExample !== undefined
            ? { example: detail.responseExample }
            : {}),
        },
      },
    },
  };
  for (const error of detail.errors) {
    responses[error.status] = {
      description: error.code.replaceAll("_", " ").toLowerCase(),
      content: {
        "application/json": {
          schema: { $ref: "#/components/schemas/ErrorEnvelope" },
        },
      },
    };
  }
  return responses;
}

function parseJson(text) {
  if (!text) return undefined;
  try {
    return JSON.parse(text.trim());
  } catch {
    return undefined;
  }
}

function schemaFromExample(example) {
  if (example === null) return { type: "null" };
  if (Array.isArray(example)) {
    return {
      type: "array",
      items: example.length > 0 ? schemaFromExample(example[0]) : {},
    };
  }
  if (typeof example === "object") {
    return {
      type: "object",
      properties: Object.fromEntries(
        Object.entries(example).map(([key, value]) => [
          key,
          schemaFromExample(value),
        ]),
      ),
      additionalProperties: true,
    };
  }
  if (typeof example === "number")
    return { type: Number.isInteger(example) ? "integer" : "number" };
  return { type: typeof example };
}

function parseInlineJson(text) {
  if (!text) return undefined;
  const match = text.match(/(\{.*\}|\[.*\])/);
  return match ? parseJson(match[1]) : undefined;
}

function createPostmanCollection(operations) {
  const grouped = new Map();
  for (const operation of operations) {
    const detail = parseDetail(operation.detail);
    const items = grouped.get(operation.module) ?? [];
    const path = operation.path.replace(/\{([^}]+)\}/g, ":$1");
    const url = {
      raw: `{{baseUrl}}${path}`,
      host: ["{{baseUrl}}"],
      path: path.split("/").filter(Boolean),
      ...(detail.parameters.some((parameter) => parameter.in === "query")
        ? {
            query: detail.parameters
              .filter((parameter) => parameter.in === "query")
              .map((parameter) => ({
                key: parameter.name,
                value: "",
                disabled: true,
              })),
          }
        : {}),
    };
    items.push({
      name: `${operation.method.toUpperCase()} ${operation.path} - ${operation.summary}`,
      request: {
        method: operation.method.toUpperCase(),
        header:
          operation.method === "get" || operation.method === "delete"
            ? []
            : [
                { key: "Content-Type", value: "application/json" },
                { key: "X-CSRF-Token", value: "{{csrfToken}}", disabled: true },
                { key: "Idempotency-Key", value: "{{$guid}}", disabled: true },
              ],
        ...(detail.requestExample !== undefined
          ? {
              body: {
                mode: "raw",
                raw: JSON.stringify(detail.requestExample, null, 2),
                options: { raw: { language: "json" } },
              },
            }
          : {}),
        url,
        description: `${operation.auth}; required role: ${operation.role}. See DOC-07 section ${operation.anchor.toUpperCase()}.`,
      },
      response: [],
    });
    grouped.set(operation.module, items);
  }
  return {
    info: {
      name: "SHAAJ Extended API",
      description:
        "Generated from docs/07_api_documentation.md. Set baseUrl to the API origin and /api/v1 prefix. Browser cookie authentication is managed by the client cookie jar.",
      schema:
        "https://schema.getpostman.com/json/collection/v2.1.0/collection.json",
    },
    variable: [
      { key: "baseUrl", value: "http://localhost:4000/api/v1" },
      { key: "csrfToken", value: "" },
    ],
    item: [...grouped.entries()]
      .sort(([left], [right]) => left.localeCompare(right))
      .map(([name, item]) => ({ name, item })),
  };
}

async function writeJson(path, data) {
  await mkdir(dirname(path), { recursive: true });
  await writeFile(path, `${JSON.stringify(data, null, 2)}\n`);
}
