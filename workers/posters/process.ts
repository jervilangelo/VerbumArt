import { createHash } from "node:crypto";

import type { PostgrestSingleResponse, SupabaseClient } from "@supabase/supabase-js";
import type { Browser } from "playwright";
import { z } from "zod";

import { detectImageType } from "../../lib/assets/signature.ts";
import { ProviderError } from "../../lib/providers/http.ts";
import { templateSpecSchema } from "../../lib/rendering/template.ts";
import type { Database, Json } from "../../lib/supabase/database.types.ts";
import { IMAGES } from "../lib/synthetic-images.ts";
import { renderWithGates } from "../quality/pipeline.ts";
import { RENDERER_VERSION } from "../render/renderer.ts";

/**
 * Processes one claimed poster run (MASTER_PLAN §3 poster-designer + quality-control): load the
 * snapshot inputs, fetch the artwork bytes, render through the quality gates with bounded
 * regeneration, upload the PNG, register the poster, record its check and finish the run.
 */

type Worker = SupabaseClient<Database>;

const snapshotSchema = z.object({
  schemaVersion: z.literal(1),
  matchId: z.uuid(),
  templateId: z.uuid(),
  brandingId: z.uuid(),
  verificationId: z.uuid(),
  quoteId: z.uuid(),
  focus: z.enum(["center", "top", "bottom", "left", "right"]).default("center"),
});

const IMAGE_HOSTS = ["www.artic.edu", "openaccess-cdn.clevelandart.org"];
const MAX_IMAGE_BYTES = 20 * 1024 * 1024;
const AIC_USER_AGENT = "VerbumArt (open-source quotation poster tool)";

// Plain fields, not parameter properties: Node runs workers with type stripping only.
export class RunFailure extends Error {
  readonly code: string;
  constructor(code: string, message: string) {
    super(message);
    this.code = code;
    this.name = "RunFailure";
  }
}

function must<T>(result: PostgrestSingleResponse<T>, code: string): NonNullable<T> {
  if (result.error || result.data === null) throw new RunFailure(code, result.error?.message ?? "not found");
  return result.data as NonNullable<T>;
}

/** Artwork bytes: synthetic in the test environment, otherwise the museum image (no imitation of browsers). */
export async function fetchArtwork(
  url: string,
  environment: string,
): Promise<{ bytes: Uint8Array; mime: "image/png" | "image/jpeg" | "image/webp" }> {
  if (environment === "test") {
    const digest = createHash("sha256").update(url).digest()[0]!;
    const bytes = (digest % 2 === 0 ? IMAGES.dark : IMAGES.light)();
    return { bytes, mime: "image/png" };
  }
  const target = new URL(url);
  if (target.protocol !== "https:" || !IMAGE_HOSTS.includes(target.hostname)) {
    throw new RunFailure("image_host_not_allowed", target.hostname);
  }
  const response = await fetch(target, {
    // AIC's documented client identification; the image service answers 403 without it.
    headers:
      target.hostname === "www.artic.edu"
        ? { "AIC-User-Agent": AIC_USER_AGENT, "User-Agent": AIC_USER_AGENT }
        : { "User-Agent": AIC_USER_AGENT },
    redirect: "error",
    signal: AbortSignal.timeout(20_000),
  });
  if (response.status === 429) throw new ProviderError("rate_limited", "429");
  if (!response.ok) throw new RunFailure("image_unavailable", String(response.status));
  if (Number(response.headers.get("content-length") ?? 0) > MAX_IMAGE_BYTES)
    throw new RunFailure("image_too_large", "declared");
  const bytes = new Uint8Array(await response.arrayBuffer());
  if (bytes.byteLength > MAX_IMAGE_BYTES) throw new RunFailure("image_too_large", "actual");
  const mime = detectImageType(bytes);
  if (!mime) throw new RunFailure("image_not_raster", "signature");
  return { bytes, mime };
}

export function attributionFrom(citation: Record<string, unknown>, fallbackAuthor: string): string {
  const author =
    typeof citation.author === "string" && citation.author.trim() ? citation.author.trim() : fallbackAuthor;
  const work = typeof citation.work === "string" && citation.work.trim() ? citation.work.trim() : null;
  return work ? `${author}, ${work}` : author;
}

export async function processPosterRun(
  worker: Worker,
  browser: Browser,
  run: Database["public"]["Tables"]["pipeline_runs"]["Row"],
  environment: string,
): Promise<{ state: "succeeded" | "review" | "failed"; summary: Record<string, unknown> }> {
  const snapshot = snapshotSchema.parse(run.policy_snapshot);
  const ws = run.workspace_id;

  const match = must(
    await worker
      .from("artwork_matches")
      .select("artwork_id, license_id, passed, score, subscores, verification_id")
      .eq("workspace_id", ws)
      .eq("id", snapshot.matchId)
      .single(),
    "match_missing",
  );
  const [artwork, license, verification, overview, templateRow, branding, workspace] = await Promise.all([
    worker.from("artworks").select("image_url").eq("id", match.artwork_id).single(),
    worker
      .from("artwork_licenses")
      .select("eligibility, license_code, checked_at")
      .eq("id", match.license_id)
      .single(),
    worker
      .from("quotation_verifications")
      .select("display_text, resolved_citation")
      .eq("id", snapshot.verificationId)
      .single(),
    worker
      .from("quotation_overview")
      .select("eligible, normalized_hash, claimed_author")
      .eq("id", snapshot.quoteId)
      .single(),
    worker
      .from("poster_templates")
      .select("spec")
      .eq("workspace_id", ws)
      .eq("id", snapshot.templateId)
      .single(),
    worker
      .from("branding_configs")
      .select("palette, watermark")
      .eq("workspace_id", ws)
      .eq("id", snapshot.brandingId)
      .single(),
    worker.from("workspaces").select("policy").eq("id", ws).single(),
  ]);
  const template = templateSpecSchema.parse(must(templateRow, "template_missing").spec);
  const v = must(verification, "verification_missing");
  const o = must(overview, "quote_missing");
  const lic = must(license, "license_missing");
  const brand = must(branding, "branding_missing");
  const palette = brand.palette as { ink: string; paper: string };
  const watermark = brand.watermark as { text?: string; position?: string };
  const policy = (must(workspace, "workspace_missing").policy ?? {}) as {
    artwork?: { reuseCooldownDays?: number };
  };
  const displayText = v.display_text;
  if (!displayText) throw new RunFailure("no_display_text", "The verification has no display text.");
  const attribution = attributionFrom(
    (v.resolved_citation ?? {}) as Record<string, unknown>,
    o.claimed_author ?? "",
  );
  const subscores = (match.subscores ?? {}) as Record<string, number>;

  const image = await fetchArtwork(must(artwork, "artwork_missing").image_url, environment);
  const job = {
    template,
    displayText,
    attribution,
    watermark:
      watermark.text && watermark.position && watermark.position !== "none"
        ? {
            text: watermark.text,
            position: watermark.position as "bottom-right" | "bottom-left" | "top-right" | "top-left",
          }
        : null,
    palette: { ink: palette.ink, paper: palette.paper },
    image,
    focus: snapshot.focus,
  };

  const { attempts, outcome, reason } = await renderWithGates(browser, job, {
    expected: { displayText, attribution },
    quote: { eligible: o.eligible === true, normalizedHash: o.normalized_hash ?? "" },
    license: { eligibility: lic.eligibility, licenseCode: lic.license_code, checkedAt: lic.checked_at },
    match: { passed: match.passed, semantic: Number(subscores.semantic ?? 0), total: Number(match.score) },
    // Destination history arrives with publications (Phase 8).
    history: { publishedQuoteHashes: new Set(), artworkDaysAgo: null },
    policy: { cooldownDays: policy.artwork?.reuseCooldownDays ?? 30, rightsMaxAgeDays: 30 },
  });
  const final = attempts.at(-1)!;

  const renderKey = createHash("sha256")
    .update(
      JSON.stringify({
        snapshot,
        renderer: RENDERER_VERSION,
        adjustments: final.adjustments,
        image: final.manifest.inputs.imageSha256,
      }),
    )
    .digest("hex");
  const path = `${ws}/${run.id}/${final.manifest.output.sha256}.png`;
  const upload = await worker.storage
    .from("posters")
    .upload(path, final.png, { contentType: "image/png", upsert: false });
  if (upload.error && !/exists/i.test(upload.error.message))
    throw new RunFailure("upload_failed", upload.error.message);

  const poster = must(
    await worker.rpc("register_generated_poster", {
      p_workspace_id: ws,
      p_run_id: run.id,
      p_template_id: snapshot.templateId,
      p_branding_id: snapshot.brandingId,
      p_match_id: snapshot.matchId,
      p_render_key: renderKey,
      p_renderer_version: RENDERER_VERSION,
      p_asset_path: path,
      p_sha256: final.manifest.output.sha256,
      p_width: final.manifest.output.width,
      p_height: final.manifest.output.height,
      p_manifest: final.manifest as unknown as Json,
    }),
    "register_failed",
  );
  must(
    await worker.rpc("record_quality_check", {
      p_workspace_id: ws,
      p_poster_id: poster.id,
      p_attempt: final.attempt,
      p_report: final.report as unknown as Json,
    }),
    "quality_record_failed",
  );

  const state = outcome === "eligible" ? "succeeded" : outcome === "review" ? "review" : "failed";
  return {
    state,
    summary: { posterId: poster.id, verdict: final.report.verdict, attempts: attempts.length, code: reason },
  };
}
