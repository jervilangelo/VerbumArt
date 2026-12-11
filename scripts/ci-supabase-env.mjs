#!/usr/bin/env node
/**
 * CI helper: reads `supabase status -o json` output and prints the two public variables the app
 * needs, in GITHUB_ENV format. Key names differ between CLI versions, so they are matched by
 * pattern. Logs key names to stderr for diagnosis, never values.
 */
import { readFileSync } from "node:fs";

const raw = readFileSync(process.argv[2] ?? 0, "utf8");
const start = raw.indexOf("{");
if (start === -1) {
  console.error("supabase status produced no JSON object");
  process.exit(1);
}

/** Flatten nested objects into [path, value] pairs. */
function* entries(value, path = []) {
  if (value && typeof value === "object") {
    for (const [key, child] of Object.entries(value)) yield* entries(child, [...path, key]);
  } else if (typeof value === "string") {
    yield [
      path
        .join(".")
        .toUpperCase()
        .replace(/[^A-Z0-9]+/g, "_"),
      value,
    ];
  }
}

const all = [...entries(JSON.parse(raw.slice(start)))];
console.error(`supabase status keys: ${all.map(([name]) => name).join(", ")}`);

const find = (...patterns) => {
  for (const pattern of patterns) {
    const hit = all.find(([name]) => pattern.test(name));
    if (hit) return hit[1];
  }
  return undefined;
};

const url = find(/(^|_)API_URL$/, /(^|_)API_EXTERNAL_URL$/);
const key = find(/PUBLISHABLE/, /(^|_)ANON_KEY$/);

if (!url || !key) {
  console.error("Could not find the API URL and publishable key in supabase status output");
  process.exit(1);
}

process.stdout.write(`NEXT_PUBLIC_SUPABASE_URL=${url}\nNEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=${key}\n`);
