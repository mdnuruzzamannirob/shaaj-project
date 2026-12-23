import { readFile } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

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
const localEnvironmentPath = resolve(
  repositoryRoot,
  "apps/api/docs/postman/environments/local.postman_environment.json",
);
const stagingEnvironmentPath = resolve(
  repositoryRoot,
  "apps/api/docs/postman/environments/staging.postman_environment.json",
);

const [
  contract,
  openApiText,
  collectionText,
  localEnvironmentText,
  stagingEnvironmentText,
] = await Promise.all([
  readFile(contractPath, "utf8"),
  readFile(openApiPath, "utf8"),
  readFile(collectionPath, "utf8"),
  readFile(localEnvironmentPath, "utf8"),
  readFile(stagingEnvironmentPath, "utf8"),
]);
const openApi = JSON.parse(openApiText);
const collection = JSON.parse(collectionText);
const collectionVariables = Object.fromEntries(
  (collection.variable ?? []).map(({ key, value }) => [key, value]),
);
const localEnvironment = JSON.parse(localEnvironmentText);
const stagingEnvironment = JSON.parse(stagingEnvironmentText);
const expectedCount = countSummaryOperations(contract);
const operations = Object.entries(openApi.paths ?? {}).flatMap(
  ([path, pathItem]) =>
    Object.entries(pathItem)
      .filter(([method]) =>
        ["get", "post", "put", "patch", "delete"].includes(method),
      )
      .map(([method, operation]) => ({ path, method, operation })),
);
const errors = [];

if (openApi.openapi !== "3.1.0") errors.push("OpenAPI version must be 3.1.0.");
if (!openApi.info?.title || !openApi.info?.version)
  errors.push("OpenAPI info title and version are required.");
if (!openApi.components?.schemas?.ErrorEnvelope)
  errors.push("OpenAPI ErrorEnvelope schema is required.");
const securitySchemes = openApi.components?.securitySchemes ?? {};
if (Object.keys(securitySchemes).length === 0)
  errors.push("OpenAPI security schemes are required.");
if (operations.length !== expectedCount) {
  errors.push(
    `OpenAPI has ${operations.length} operations; DOC-07 has ${expectedCount}.`,
  );
}

const operationIds = operations.map(({ operation }) => operation.operationId);
if (new Set(operationIds).size !== operationIds.length)
  errors.push("OpenAPI operationId values must be unique.");
for (const { path, method, operation } of operations) {
  if (
    !operation.summary ||
    !operation.tags?.length ||
    !operation.responses?.["200"]
  ) {
    errors.push(`Incomplete operation: ${method.toUpperCase()} ${path}.`);
  }
  const declaredPathParameters = new Set(
    (operation.parameters ?? [])
      .filter((parameter) => parameter.in === "path" && parameter.required)
      .map((parameter) => parameter.name),
  );
  for (const [, name] of path.matchAll(/\{([^}]+)\}/g)) {
    if (!declaredPathParameters.has(name))
      errors.push(
        `Missing required path parameter ${name} on ${method.toUpperCase()} ${path}.`,
      );
  }
  for (const requirement of operation.security ?? []) {
    for (const scheme of Object.keys(requirement)) {
      if (!securitySchemes[scheme])
        errors.push(
          `Unknown security scheme ${scheme} on ${method.toUpperCase()} ${path}.`,
        );
    }
  }
}

const collectionRequests = flattenItems(collection.item ?? []);
if (collectionRequests.length !== expectedCount) {
  errors.push(
    `Postman collection has ${collectionRequests.length} requests; DOC-07 has ${expectedCount}.`,
  );
}
const collectionBySignature = new Map();
const cookieNames = new Set(
  Object.values(securitySchemes)
    .filter((scheme) => scheme.in === "cookie")
    .map((scheme) => scheme.name),
);
for (const item of collectionRequests) {
  const signature = requestSignature(item.request);
  if (collectionBySignature.has(signature))
    errors.push(`Duplicate Postman request: ${signature}.`);
  collectionBySignature.set(signature, item);
}
for (const { path, method, operation } of operations) {
  const signature = `${method.toUpperCase()} ${path}`;
  const item = collectionBySignature.get(signature);
  if (!item) {
    errors.push(`Postman request missing: ${signature}.`);
    continue;
  }
  const apiKeyName =
    item.request.auth?.type === "apikey"
      ? item.request.auth.apikey?.find(({ key }) => key === "key")?.value
      : undefined;
  if (cookieNames.has(apiKeyName))
    errors.push(
      `Postman must use its cookie jar, not an API-key header, for ${signature}.`,
    );
  for (const parameter of operation.parameters ?? []) {
    if (parameter.in !== "header") continue;
    const header = (item.request.header ?? []).find(
      ({ key }) => key.toLowerCase() === parameter.name.toLowerCase(),
    );
    if (!header)
      errors.push(
        `Postman header ${parameter.name} is missing on ${signature}.`,
      );
    if (
      parameter.name.toLowerCase() === "x-csrf-token" &&
      header?.value !== "{{csrfToken}}"
    )
      errors.push(`Postman CSRF variable is not wired on ${signature}.`);
    if (
      parameter.name.toLowerCase() === "idempotency-key" &&
      header?.value !== "{{$guid}}"
    )
      errors.push(`Postman idempotency key is not generated on ${signature}.`);
  }
}

validateEnvironment(localEnvironment, "local", errors);
validateEnvironment(stagingEnvironment, "staging", errors);
if (
  environmentValues(localEnvironment).baseUrl !== "http://localhost:4000/api/v1"
) {
  errors.push(
    "Local Postman environment must target the documented local API URL.",
  );
}
if (environmentValues(stagingEnvironment).baseUrl !== "") {
  errors.push(
    "Staging baseUrl must remain blank until the real staging origin is supplied.",
  );
}
if (collectionVariables.baseUrl !== "http://localhost:4000/api/v1") {
  errors.push(
    "Postman collection must default to the documented local API URL.",
  );
}
if (!("csrfToken" in collectionVariables))
  errors.push("Postman collection is missing its csrfToken variable.");

if (errors.length > 0) {
  console.error(errors.map((error) => `- ${error}`).join("\n"));
  process.exitCode = 1;
} else {
  console.log(
    `Validated ${operations.length} OpenAPI operations and ${collectionRequests.length} Postman requests against DOC-07.`,
  );
}

function countSummaryOperations(markdown) {
  const start = markdown.indexOf("## 3. Endpoint Summary");
  const end = markdown.indexOf("## 4. Endpoint Detail", start);
  if (start < 0 || end < 0)
    throw new Error("DOC-07 endpoint summary section is missing.");
  return markdown
    .slice(start, end)
    .split("\n")
    .filter((line) =>
      /^\|\s*[^|]+\|\s*(GET|POST|PUT|PATCH|DELETE)\s*\|/i.test(line),
    ).length;
}

function flattenItems(items) {
  return items.flatMap((item) =>
    item.request ? [item] : flattenItems(item.item ?? []),
  );
}

function requestSignature(request) {
  const path = (request.url?.path ?? [])
    .map((part) => String(part).replace(/^:([^/]+)$/, "{$1}"))
    .join("/");
  return `${request.method.toUpperCase()} /${path}`;
}

function environmentValues(environment) {
  return Object.fromEntries(
    (environment.values ?? []).map(({ key, value }) => [key, value]),
  );
}

function validateEnvironment(environment, expectedName, errors) {
  if (environment._postman_variable_scope !== "environment")
    errors.push(`${expectedName} Postman file must be an environment export.`);
  const values = environmentValues(environment);
  for (const key of ["baseUrl", "csrfToken"]) {
    if (!(key in values))
      errors.push(`${expectedName} Postman environment is missing ${key}.`);
  }
  for (const { key, value } of environment.values ?? []) {
    if (/(token|secret|password|credential)/i.test(key) && value)
      errors.push(
        `${expectedName} Postman environment must not contain a populated secret variable (${key}).`,
      );
  }
}
