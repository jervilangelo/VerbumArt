import type { Browser } from "playwright";

import {
  evaluatePoster,
  nextStep,
  type LayoutAdjustments,
  type QualityInput,
  type QualityReport,
} from "../../lib/quality/gates.ts";
import type { RenderManifest } from "../../lib/rendering/manifest.ts";
import { renderPoster, type RenderJob } from "../render/renderer.ts";

/**
 * Render → evaluate → bounded regeneration (MASTER_PLAN §4): at most two layout re-renders, and only
 * while every hard failure is fixable by layout. Every attempt is returned so each check can be
 * recorded (poster_quality_checks is append-only).
 */
export interface Attempt {
  attempt: number;
  adjustments: LayoutAdjustments;
  png: Buffer;
  manifest: RenderManifest;
  report: QualityReport;
}

export type Outcome = "eligible" | "review" | "blocked";

export async function renderWithGates(
  browser: Browser,
  job: RenderJob,
  context: Omit<QualityInput, "manifest" | "template">,
): Promise<{ attempts: Attempt[]; outcome: Outcome; reason: string | null }> {
  const attempts: Attempt[] = [];
  let adjustments: LayoutAdjustments = { ...job.adjustments };

  for (let attempt = 0; ; attempt += 1) {
    const { png, manifest } = await renderPoster(browser, { ...job, adjustments });
    const report = evaluatePoster({ ...context, manifest, template: job.template });
    attempts.push({ attempt, adjustments, png, manifest, report });

    const step = nextStep(report, attempt);
    if (step.action === "accept") return { attempts, outcome: "eligible", reason: null };
    if (step.action === "review") return { attempts, outcome: "review", reason: report.softFlags.join(",") };
    if (step.action === "block") return { attempts, outcome: "blocked", reason: step.reason };
    adjustments = { ...adjustments, ...step.adjustments };
  }
}
