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
const requestNames = new Set(collectionRequests.map((item) => item.name));
for (const { path, method, operation } of operations) {
  const expectedName = `${method.toUpperCase()} ${path} - ${operation.summary}`;
  if (!requestNames.has(expectedName))
    errors.push(`Postman request missing: ${expectedName}.`);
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
