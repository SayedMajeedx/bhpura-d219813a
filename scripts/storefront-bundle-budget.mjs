// Measures the static client dependency closure, not total network traffic or Lighthouse timing.
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { gzipSync } from "node:zlib";
import { pathToFileURL } from "node:url";
import ts from "typescript";

export function staticImports(code) {
  const file = ts.createSourceFile(
    "chunk.js",
    code,
    ts.ScriptTarget.Latest,
    false,
    ts.ScriptKind.JS,
  );
  return file.statements.flatMap((statement) => {
    if (!ts.isImportDeclaration(statement) && !ts.isExportDeclaration(statement)) return [];
    const specifier = statement.moduleSpecifier;
    return specifier && ts.isStringLiteral(specifier) && specifier.text.startsWith("./")
      ? [specifier.text.slice(2)]
      : [];
  });
}

export function closure(roots, files) {
  const seen = new Set();
  const walk = (name) => {
    if (seen.has(name)) return;
    const file = files.get(name);
    if (!file) throw new Error(`Missing static client chunk: ${name}`);
    seen.add(name);
    file.imports.forEach(walk);
  };
  roots.forEach(walk);
  return [...seen];
}

const routes = {
  home: "_slug.index-",
  product: "_slug.product._id-",
  category: "_slug._category-",
};
// Small headroom for platform/build variation; tighten as further route splitting lands.
const gzipBudgets = { home: 680_000, product: 715_000, category: 680_000 };

function main() {
  const dir = join("dist", "client", "assets");
  const names = readdirSync(dir).filter((name) => name.endsWith(".js"));
  const files = new Map();
  const roots = (prefix) => {
    const matches = names.filter((name) => name.startsWith(prefix));
    if (!matches.length) throw new Error(`Build has no chunks for ${prefix}`);
    return matches;
  };
  // Avoid parsing unrelated admin chunks unless they actually enter a storefront dependency graph.
  const read = (name) => {
    if (!files.has(name) && names.includes(name)) {
      const bytes = readFileSync(join(dir, name));
      files.set(name, {
        imports: staticImports(bytes.toString()),
        raw: bytes.length,
        gzip: gzipSync(bytes).length,
      });
    }
    return files.get(name);
  };
  for (const [route, prefix] of Object.entries(routes)) {
    const chunks = closure([...roots("src-"), ...roots("_slug.route-"), ...roots(prefix)], {
      get: read,
    });
    const total = chunks.reduce(
      (sum, name) => {
        const file = read(name);
        return { raw: sum.raw + file.raw, gzip: sum.gzip + file.gzip };
      },
      { raw: 0, gzip: 0 },
    );
    const budget = gzipBudgets[route];
    console.log(
      `${route}: ${chunks.length} chunks, ${total.raw} raw bytes, ${total.gzip} gzip bytes (budget ${budget})`,
    );
    if (process.argv.includes("--check")) {
      const deferred = chunks.filter((name) =>
        /^(QuickViewModal|QuickAddSheet|SearchOverlay|vendor-barcode|jspdf\.es\.min)-/.test(name),
      );
      if (total.gzip > budget || deferred.length) {
        console.error(
          `${route}: storefront bundle budget breached or deferred tools loaded eagerly: ${deferred.join(", ")}`,
        );
        process.exitCode = 1;
      }
    }
  }
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) main();
