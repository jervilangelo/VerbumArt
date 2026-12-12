#!/usr/bin/env node
/**
 * Drains queued poster runs: claim → render with quality gates → upload → register → finish.
 *
 *   node workers/drain-posters.ts [--max N]
 *
 * Needs NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SECRET_KEY (or SUPABASE_SERVICE_ROLE_KEY) for a
 * local or CI database only. Production runs go through the scoped worker broker (MASTER_PLAN §6,
 * Phase 9); elevated keys never live in GitHub Actions, so this script refuses other environments.
 */
import { createClient } from "@supabase/supabase-js";

import type { Database } from "../lib/supabase/database.types.ts";

import { RunFailure, processPosterRun } from "./posters/process.ts";
import { launchRenderer } from "./render/renderer.ts";

const environment = process.env.VERBUMART_ENV ?? "local";
if (!["local", "test"].includes(environment)) {
  console.error(
    `Refusing to run with VERBUMART_ENV=${environment}: production work goes through the worker broker.`,
  );
  process.exit(2);
}
const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const key = process.env.SUPABASE_SECRET_KEY ?? process.env.SUPABASE_SERVICE_ROLE_KEY;
if (!url || !key || !/^https?:\/\/(127\.0\.0\.1|localhost)(:\d+)?$/.test(url)) {
  console.error("Set NEXT_PUBLIC_SUPABASE_URL (a local Supabase) and SUPABASE_SECRET_KEY.");
  process.exit(2);
}

const maxIndex = process.argv.indexOf("--max");
const max = maxIndex > 0 ? Number(process.argv[maxIndex + 1]) : 10;

const worker = createClient<Database>(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
const browser = await launchRenderer();
let processed = 0;
try {
  while (processed < max) {
    const { data, error } = await worker.rpc("claim_poster_run");
    if (error) throw new Error(`claim failed: ${error.message}`);
    const run = data?.[0];
    if (!run) break;
    processed += 1;
    try {
      const { state, summary } = await processPosterRun(worker, browser, run, environment);
      await worker.rpc("finish_poster_run", {
        p_run_id: run.id,
        p_state: state,
        p_summary: summary as never,
      });
      console.warn(`${run.id}: ${state} ${JSON.stringify(summary)}`);
    } catch (failure) {
      const code = failure instanceof RunFailure ? failure.code : "worker_error";
      await worker.rpc("finish_poster_run", { p_run_id: run.id, p_state: "failed", p_summary: { code } });
      console.error(`${run.id}: failed ${code} ${failure instanceof Error ? failure.message : ""}`);
    }
  }
} finally {
  await browser.close();
}
console.warn(`Processed ${processed} run(s).`);
