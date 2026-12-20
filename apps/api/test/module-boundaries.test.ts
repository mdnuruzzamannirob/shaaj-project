import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { relative, resolve } from "node:path";
import { test } from "node:test";
import ts from "typescript";

const sourceRoot = resolve(import.meta.dirname, "../src");
const resourceMethods = new Set(["get", "post", "put", "patch", "delete"]);

function sourceFiles(directory: string): string[] {
  return readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
    const path = resolve(directory, entry.name);
    if (entry.isDirectory() && entry.name !== "generated") return sourceFiles(path);
    return entry.isFile() && entry.name.endsWith(".ts") ? [path] : [];
  });
}

function visit(node: ts.Node, inspect: (child: ts.Node) => void) {
  inspect(node);
  ts.forEachChild(node, (child) => visit(child, inspect));
}

test("API module layers follow HTTP and persistence dependency boundaries", () => {
  const failures: string[] = [];
  for (const path of sourceFiles(sourceRoot)) {
    const route = path.endsWith(".routes.ts");
    const http = route || path.endsWith(".controller.ts");
    const domain = path.endsWith(".service.ts") || path.endsWith(".repository.ts");
    if (!http && !domain) continue;
    const source = ts.createSourceFile(path, readFileSync(path, "utf8"), ts.ScriptTarget.Latest, true);
    visit(source, (node) => {
      const location = `${relative(sourceRoot, path)}:${source.getLineAndCharacterOfPosition(node.getStart()).line + 1}`;
      if (domain && ts.isImportDeclaration(node) && ts.isStringLiteral(node.moduleSpecifier)) {
        const dependency = node.moduleSpecifier.text;
        if (dependency === "express" || /\.(routes|controller)\.ts$/.test(dependency)) {
          failures.push(`${location} imports the HTTP layer`);
        }
      }
      if (!http || !ts.isPropertyAccessExpression(node) || !ts.isIdentifier(node.expression)) return;
      const owner = node.expression.text;
      if (["prisma", "tx", "transaction"].includes(owner)) {
        failures.push(`${location} contains a database member access`);
      }

      if (!route || (owner !== "router" && owner !== "app") || !resourceMethods.has(node.name.text)) return;
      if (!ts.isCallExpression(node.parent) || node.parent.expression !== node) return;
      const handler = node.parent.arguments.at(-1);
      if (handler && (ts.isArrowFunction(handler) || ts.isFunctionExpression(handler))) {
        failures.push(`${location} registers an inline resource handler`);
      }
    });
  }
  assert.deepEqual(failures, []);
});
