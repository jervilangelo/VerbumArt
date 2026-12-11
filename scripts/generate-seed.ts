// Generates supabase/seed.sql from the pilot workspace profile. Run with `pnpm seed:generate`.
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

import { parseWorkspaceConfig, seedSql } from "../lib/workspace-config/seed.ts";

const root = join(import.meta.dirname, "..");
const source = "profiles/the-bruised-pilgrim/workspace.yaml";
const config = parseWorkspaceConfig(readFileSync(join(root, source), "utf8"));
writeFileSync(join(root, "supabase/seed.sql"), seedSql(config, source));
console.warn(`Wrote supabase/seed.sql from ${source}`);
