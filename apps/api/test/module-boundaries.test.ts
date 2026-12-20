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

test("API HTTP layers delegate data access and resource handlers", () => {
  const failures: string[] = [];
  for (const path of sourceFiles(sourceRoot)) {
    if (!path.endsWith(".routes.ts") && !path.endsWith(".controller.ts")) continue;
    const source = ts.createSourceFile(path, readFileSync(path, "utf8"), ts.ScriptTarget.Latest, true);
    visit(source, (node) => {
      if (!ts.isPropertyAccessExpression(node) || !ts.isIdentifier(node.expression)) return;
      const owner = node.expression.text;
      const location = `${relative(sourceRoot, path)}:${source.getLineAndCharacterOfPosition(node.getStart()).line + 1}`;
      if (["prisma", "tx", "transaction"].includes(owner)) {
        failures.push(`${location} contains a database member access`);
      }

      if (!path.endsWith(".routes.ts") || owner !== "router" || !resourceMethods.has(node.name.text)) return;
      if (!ts.isCallExpression(node.parent) || node.parent.expression !== node) return;
      const handler = node.parent.arguments.at(-1);
      if (handler && (ts.isArrowFunction(handler) || ts.isFunctionExpression(handler))) {
        failures.push(`${location} registers an inline resource handler`);
      }
    });
  }
  assert.deepEqual(failures, []);
});
