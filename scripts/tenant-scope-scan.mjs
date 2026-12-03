// Tenant'a ait modellerde tenantId filtresi/verisi eksik Prisma çağrılarını listeler (statik, sezgisel).
// Kullanım: node scripts/tenant-scope-scan.mjs  → eksik varsa 1 ile çıkar.
// Bilinçli istisna: çağrının en fazla 2 satır üstüne `// tenant-scope-scan: ok <gerekçe>` yazın.
import fs from "node:fs";
import path from "node:path";

const schema = fs.readFileSync("prisma/schema.prisma", "utf8");
const tenantModels = new Set();
for (const m of schema.matchAll(/^model (\w+) \{([\s\S]*?)^\}/gm)) {
  // User, Better Auth tarafından da kullanıldığı için çalışma zamanı korumasının dışında; burada yine taranır.
  if (/^\s+tenantId\s/m.test(m[2])) tenantModels.add(m[1][0].toLowerCase() + m[1].slice(1));
}

const OPS = [
  "findUnique",
  "findUniqueOrThrow",
  "findFirst",
  "findFirstOrThrow",
  "findMany",
  "update",
  "updateMany",
  "delete",
  "deleteMany",
  "upsert",
  "count",
  "aggregate",
  "groupBy",
  "create",
  "createMany",
].join("|");

const files = [];
(function walk(dir) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      if (!["generated", "node_modules"].includes(entry.name)) walk(p);
    } else if (/\.(ts|tsx)$/.test(entry.name)) {
      files.push(p);
    }
  }
})("src");

function argText(source, start) {
  let depth = 0;
  for (let i = start; i < source.length; i++) {
    const c = source[i];
    if (c === "(" || c === "{" || c === "[") depth++;
    else if (c === ")" || c === "}" || c === "]") {
      depth--;
      if (depth === 0) return source.slice(start, i + 1);
    }
  }
  return source.slice(start);
}

const callRe = new RegExp(String.raw`\b(?:prisma|tx|db)\.(\w+)\.(${OPS})\(`, "g");
const misses = [];
for (const file of files) {
  const source = fs.readFileSync(file, "utf8");
  if (source.includes("tenant-scope-scan: skip-file")) continue;
  const lines = source.split("\n");
  for (const m of source.matchAll(callRe)) {
    if (!tenantModels.has(m[1])) continue;
    const line = source.slice(0, m.index).split("\n").length;
    if (lines.slice(Math.max(0, line - 3), line).some((l) => l.includes("tenant-scope-scan: ok"))) continue;
    const text = argText(source, m.index + m[0].length - 1);
    if (!text.includes("tenantId")) misses.push(`${file.replaceAll("\\", "/")}:${line}  ${m[1]}.${m[2]}`);
  }
}

for (const miss of misses) console.log(miss);
console.error(`tenantId eksik çağrı: ${misses.length}`);
process.exit(misses.length ? 1 : 0);
