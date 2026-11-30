// npm run i18n:check
// Fails when: en and vi have different keys, a value is empty, {{placeholders}} differ, or a key is unused.
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, extname } from "node:path";

const root = new URL("../src/", import.meta.url).pathname;
const LOCALES = join(root, "i18n/locales");
const PLURAL = /_(zero|one|two|few|many|other)$/;
const problems = [];

const flatten = (obj, prefix = "") =>
  Object.entries(obj).flatMap(([key, value]) =>
    value && typeof value === "object" ? flatten(value, `${prefix}${key}.`) : [[`${prefix}${key}`, String(value)]],
  );
const base = (key) => key.replace(PLURAL, "");
const placeholders = (text) => [...new Set([...text.matchAll(/\{\{\s*(\w+)\s*\}\}/g)].map((m) => m[1]))].sort().join(",");
const tags = (text) => [...text.matchAll(/<\/?(\w+)>/g)].map((m) => m[1]).sort().join(",");

const namespaces = readdirSync(join(LOCALES, "en")).map((f) => f.replace(".json", ""));
const bundles = {};
for (const lang of ["en", "vi"]) {
  const present = readdirSync(join(LOCALES, lang)).map((f) => f.replace(".json", ""));
  for (const ns of namespaces) if (!present.includes(ns)) problems.push(`[${lang}] missing namespace file ${ns}.json`);
  for (const ns of present) if (!namespaces.includes(ns)) problems.push(`[${lang}] extra namespace file ${ns}.json`);
  bundles[lang] = Object.fromEntries(
    present.map((ns) => [ns, flatten(JSON.parse(readFileSync(join(LOCALES, lang, `${ns}.json`), "utf8")))]),
  );
}

let total = 0;
for (const ns of namespaces) {
  const group = (entries) => {
    const map = new Map();
    for (const [key, value] of entries) {
      if (!map.has(base(key))) map.set(base(key), []);
      map.get(base(key)).push([key, value]);
    }
    return map;
  };
  const en = group(bundles.en[ns] ?? []);
  const vi = group(bundles.vi[ns] ?? []);
  total += (bundles.en[ns] ?? []).length;
  for (const key of en.keys()) if (!vi.has(key)) problems.push(`[vi] ${ns}:${key} is missing`);
  for (const key of vi.keys()) if (!en.has(key)) problems.push(`[vi] ${ns}:${key} does not exist in en`);
  for (const lang of ["en", "vi"])
    for (const [key, value] of bundles[lang][ns] ?? []) if (!value.trim()) problems.push(`[${lang}] ${ns}:${key} is empty`);
  for (const [key, enEntries] of en) {
    const viEntries = vi.get(key);
    if (!viEntries) continue;
    const enHolders = [...new Set(enEntries.map(([, v]) => placeholders(v)).flatMap((p) => p.split(",")).filter(Boolean))].sort().join(",");
    const viHolders = [...new Set(viEntries.map(([, v]) => placeholders(v)).flatMap((p) => p.split(",")).filter(Boolean))].sort().join(",");
    if (enHolders !== viHolders) problems.push(`[vi] ${ns}:${key} placeholders differ: en {{${enHolders}}} vs vi {{${viHolders}}}`);
    if (tags(enEntries[0][1]) !== tags(viEntries[0][1])) problems.push(`[vi] ${ns}:${key} markup tags differ`);
  }
}

// unused keys: a key is used if its dotted path appears as a string literal, or a dynamic prefix like `x.${...}` covers it
const files = [];
const walk = (dir) => {
  for (const name of readdirSync(dir)) {
    const path = join(dir, name);
    if (path.startsWith(LOCALES)) continue;
    if (statSync(path).isDirectory()) walk(path);
    else if ([".ts", ".tsx"].includes(extname(path)) && !/\.(test|d)\.tsx?$/.test(path) && !path.includes("/test/")) files.push(path);
  }
};
walk(root);
const source = files.map((f) => readFileSync(f, "utf8")).join("\n");
const dynamicPrefixes = [...source.matchAll(/[`'"]([\w.:]*\.)\$\{/g)].map((m) => m[1].replace(/^\w+:/, ""));
for (const ns of namespaces) {
  for (const [key] of bundles.en[ns]) {
    const path = base(key);
    const used =
      source.includes(`"${path}"`) || source.includes(`'${path}'`) || source.includes(`:${path}"`) || source.includes(`:${path}'`) ||
      source.includes(`:${path}\``) || source.includes(`\`${path}\``) ||
      dynamicPrefixes.some((prefix) => path.startsWith(prefix));
    if (!used) problems.push(`[en] ${ns}:${key} is unused`);
  }
}

if (problems.length) {
  console.error(`i18n:check found ${problems.length} problem(s):\n` + [...new Set(problems)].map((p) => "  - " + p).join("\n"));
  process.exit(1);
}
console.log(`i18n:check OK: ${namespaces.length} namespaces, ${total} English keys, vi matches (plurals, placeholders, markup), none unused.`);
