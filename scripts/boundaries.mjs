import { readdirSync, readFileSync } from "node:fs";
import { relative, resolve } from "node:path";
import ts from "typescript";

const files = readdirSync("src", { recursive: true }).filter((x) => /\.(?:tsx?|css)$/.test(x));
const config = ts.readConfigFile("tsconfig.json", ts.sys.readFile);
const { options } = ts.parseJsonConfigFileContent(config.config, ts.sys, process.cwd());
const graph = new Map();
function check(from, to) {
  const [a, m] = from.split("/"),
    [b, n, entry] = to.split("/");
  if (a === b && (a !== "modules" || m === n)) return;
  if (
    b === "modules" &&
    ["routes", "app"].includes(a) &&
    ["index.ts", "manifest.ts"].includes(entry)
  )
    return;
  if (["routes", "app", "modules"].includes(a) && ["shared", "core"].includes(b)) return;
  if (a === "routes" && b === "app") return;
  if (a === "core" && b === "shared" && ["lib", "types"].includes(n)) return;
  if (from === "main.tsx" || from === "routeTree.gen.ts") return;
  throw Error(`Forbidden dependency ${from} -> ${to}`);
}
for (const file of files) {
  const abs = resolve("src", file);
  const source = readFileSync(abs, "utf8");
  if (file.endsWith(".css")) {
    const imports = [];
    for (const match of source.matchAll(/@(?:import|reference|source)\s+["'](\.[^"']+)["']/g)) {
      const dep = relative(resolve("src"), resolve(abs, "..", match[1]));
      if (dep === "app" || dep === "shared" || dep === "core") {
        if (file === "app/base.css") continue;
      }
      check(file, dep);
      imports.push(dep);
    }
    graph.set(file, imports);
    continue;
  }
  const tree = ts.createSourceFile(file, source, ts.ScriptTarget.Latest, true);
  const deps = [];
  function visit(node) {
    let target;
    if (ts.isImportDeclaration(node) || ts.isExportDeclaration(node)) target = node.moduleSpecifier;
    if (
      ts.isCallExpression(node) &&
      (node.expression.kind === ts.SyntaxKind.ImportKeyword ||
        node.expression.getText() === "require")
    )
      target = node.arguments[0];
    if (ts.isImportTypeNode(node)) target = node.argument.literal;
    if (target) {
      if (!ts.isStringLiteralLike(target)) throw Error(`Use literal imports in ${file}`);
      const path = target.text;
      if (path.startsWith(".") || path.startsWith("@/")) {
        const resolved = ts.resolveModuleName(path, abs, options, ts.sys).resolvedModule
          ?.resolvedFileName;
        const dep = relative(
          resolve("src"),
          resolved ??
            (path.startsWith("@/") ? resolve("src", path.slice(2)) : resolve(abs, "..", path)),
        );
        check(file, dep);
        deps.push(dep);
      }
    }
    ts.forEachChild(node, visit);
  }
  visit(tree);
  graph.set(file, deps);
}
const done = new Set();
function walk(file, path = []) {
  if (path.includes(file)) throw Error(`Cycle ${[...path, file].join(" -> ")}`);
  if (done.has(file)) return;
  for (const dep of graph.get(file) ?? []) walk(dep, [...path, file]);
  done.add(file);
}
for (const file of files) walk(file);
console.log("Checked", files.length, "source files");
