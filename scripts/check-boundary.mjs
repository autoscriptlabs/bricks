// Boundary gate: tools/instruments must not import from a host engine's packages directory or
// from any internal engine package scope (@<name>-engine/*).
// Read-only. Exits non-zero with every offending file:specifier pair.
import { readdirSync, readFileSync, statSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const packageRoot = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const roots = ["src", "scripts", "adapters", "templates", "test"];
const extensions = new Set([".ts", ".mts", ".mjs", ".js", ".cjs"]);
const specifierPatterns = [
  /\bfrom\s*["']([^"']+)["']/gu,
  /\bimport\s*\(\s*["']([^"']+)["']\s*\)/gu,
  /\brequire\s*\(\s*["']([^"']+)["']\s*\)/gu,
];
// Any internal engine package scope, e.g. @some-engine or @some-engine/foo.
const engineScopePattern = /(^|\/)@[a-z0-9][a-z0-9-]*-engine(\/|$)/i;

function walk(directory) {
  const files = [];
  let entries;
  try {
    entries = readdirSync(directory, { withFileTypes: true });
  } catch {
    return files;
  }
  for (const entry of entries) {
    const path = join(directory, entry.name);
    if (entry.isDirectory()) files.push(...walk(path));
    else if (entry.isFile() && extensions.has(path.slice(path.lastIndexOf(".")))) files.push(path);
  }
  return files;
}

function isThirdPartySpecifier(specifier) {
  return specifier.startsWith("node:") || (!specifier.startsWith(".") && !specifier.startsWith("/"));
}

const offenders = [];
for (const root of roots) {
  for (const file of walk(join(packageRoot, root))) {
    const source = readFileSync(file, "utf8");
    for (const pattern of specifierPatterns) {
      pattern.lastIndex = 0;
      for (const match of source.matchAll(pattern)) {
        const specifier = match[1] ?? "";
        if (!specifier) continue;
        const normalized = specifier.replaceAll("\\", "/");
        const enginePackages = "pack" + "ages";
        const importsPackages =
          normalized.includes(`${enginePackages}/`) ||
          normalized.includes(`/${enginePackages}`);
        if (importsPackages || engineScopePattern.test(normalized)) {
          offenders.push({ file: file.slice(packageRoot.length + 1), specifier });
        }
      }
    }
  }
}

if (offenders.length > 0) {
  process.stderr.write("tools/instruments imports from the engine packages:\n");
  for (const offender of offenders) {
    process.stderr.write(`  ${offender.file}: ${offender.specifier}\n`);
  }
  process.exit(1);
}

process.stdout.write("tools/instruments boundary: 0 imports from the engine packages\n");
