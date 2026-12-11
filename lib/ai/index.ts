import type { z } from "zod";

/**
 * Provider-neutral AI contract (MASTER_PLAN §3): `generateStructured(task, schema, budget, signal)`
 * returns validated JSON and usage. Models may suggest interpretations and queries only; rights,
 * authenticity, duplicates and publishing decisions stay in evidence-backed application logic.
 * Input text is passed as quoted data, never as instructions, and no tools are exposed.
 */

export interface AiBudget {
  maxInputTokens: number;
  maxOutputTokens: number;
  timeoutMs: number;
}

export interface AiUsage {
  requests: number;
  inputTokens: number;
  outputTokens: number;
  durationMs: number;
  provider: string;
  model: string | null;
}

export interface AiTask {
  /** Stable task identifier, e.g. "quote-interpretation@1". */
  id: string;
  /** Fixed instructions owned by VerbumArt. */
  instructions: string;
  /** Untrusted data (quotation text, metadata). Delimited and labelled by the adapter. */
  data: Record<string, unknown>;
}

export interface AiProvider {
  readonly name: string;
  generateStructured<T extends z.ZodType>(
    task: AiTask,
    schema: T,
    budget: AiBudget,
    signal?: AbortSignal,
  ): Promise<{ value: z.infer<T>; usage: AiUsage }>;
}

export class AiUnavailableError extends Error {
  constructor(message = "No AI provider is configured.") {
    super(message);
    this.name = "AiUnavailableError";
  }
}

/** The default until a provider is benchmarked and configured: callers use their deterministic fallback. */
export const disabledAiProvider: AiProvider = {
  name: "disabled",
  async generateStructured() {
    throw new AiUnavailableError();
  },
};

/**
 * Runs a structured task, retrying malformed output once within budget (§3), and reports failure
 * so the caller can fall back. Never throws for provider problems.
 */
export async function tryStructured<T extends z.ZodType>(
  provider: AiProvider,
  task: AiTask,
  schema: T,
  budget: AiBudget,
  signal?: AbortSignal,
): Promise<{ ok: true; value: z.infer<T>; usage: AiUsage } | { ok: false; reason: string }> {
  for (let attempt = 0; attempt < 2; attempt += 1) {
    try {
      const result = await provider.generateStructured(task, schema, budget, signal);
      const parsed = schema.safeParse(result.value);
      if (parsed.success) return { ok: true, value: parsed.data, usage: result.usage };
    } catch (error) {
      if (error instanceof AiUnavailableError) return { ok: false, reason: "ai_unavailable" };
      return { ok: false, reason: "ai_error" };
    }
  }
  return { ok: false, reason: "ai_malformed_output" };
}
