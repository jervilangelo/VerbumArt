import { z } from "zod";

/**
 * Environment contract (schema version 1).
 *
 * Phase 1 needs only public configuration: the site URL and the Supabase project URL and publishable
 * key (MASTER_PLAN §9 keeps browser env to exactly these). Server secrets arrive with the phases that
 * use them and must never be added under a NEXT_PUBLIC_ name.
 *
 * Validation errors name the offending variable and rule but never echo a value.
 */

export const DEPLOYMENT_ENVIRONMENTS = ["local", "test", "preview", "production"] as const;
export type DeploymentEnvironment = (typeof DEPLOYMENT_ENVIRONMENTS)[number];

/** Vercel's own environment names, mapped to the VerbumArt environment each one must declare. */
const VERCEL_TO_VERBUMART: Record<string, DeploymentEnvironment> = {
  development: "local",
  preview: "preview",
  production: "production",
};

/** Environments that serve real users and must have a working database configured. */
const DEPLOYED: ReadonlySet<DeploymentEnvironment> = new Set(["preview", "production"]);

/** Public variable names that suggest a secret is about to be shipped to the browser. */
const SECRET_NAME_PATTERN = /SECRET|SERVICE_ROLE|PRIVATE|PASSWORD|TOKEN|ENCRYPTION/i;

const emptyToUndefined = (value: unknown) =>
  typeof value === "string" && value.trim() === "" ? undefined : value;

const optional = <T extends z.ZodType>(schema: T) => z.preprocess(emptyToUndefined, schema.optional());

const httpUrl = z.url({ protocol: /^https?$/, error: "must be an http(s) URL" });

const rawSchema = z.object({
  VERBUMART_ENV: z.preprocess(
    emptyToUndefined,
    z
      .enum(DEPLOYMENT_ENVIRONMENTS, { error: "must be one of local, test, preview, production" })
      .default("local"),
  ),
  VERCEL_ENV: optional(z.string()),
  NEXT_PUBLIC_SITE_URL: optional(httpUrl),
  NEXT_PUBLIC_SUPABASE_URL: optional(httpUrl),
  NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: optional(z.string().min(20, { error: "is too short to be a key" })),
});

export interface SupabasePublicConfig {
  /** Project API URL without a trailing slash. */
  url: string;
  publishableKey: string;
}

export interface ServerEnv {
  environment: DeploymentEnvironment;
  siteUrl: string | null;
  /** Null only in local or test environments that have not configured Supabase yet. */
  supabase: SupabasePublicConfig | null;
}

export interface EnvIssue {
  variable: string;
  message: string;
}

export class EnvValidationError extends Error {
  readonly issues: readonly EnvIssue[];

  constructor(issues: readonly EnvIssue[]) {
    super(
      `Invalid environment configuration:\n${issues.map((i) => `  - ${i.variable}: ${i.message}`).join("\n")}`,
    );
    this.name = "EnvValidationError";
    this.issues = issues;
  }
}

/** Decode a JWT payload's `role` claim without verifying it. Returns null for non-JWT values. */
function jwtRole(token: string): string | null {
  const parts = token.split(".");
  if (parts.length !== 3 || parts[1] === undefined) return null;
  try {
    const payload: unknown = JSON.parse(Buffer.from(parts[1], "base64url").toString("utf8"));
    if (payload && typeof payload === "object" && "role" in payload && typeof payload.role === "string") {
      return payload.role;
    }
  } catch {
    // Not a JWT. Supabase publishable keys (sb_publishable_…) are opaque strings.
  }
  return null;
}

/**
 * Validate a raw environment record. Pass the whole `process.env` object so that Next.js does not
 * inline NEXT_PUBLIC_ values at build time: runtime configuration must win on the server.
 */
export function parseServerEnv(raw: Readonly<Record<string, string | undefined>>): ServerEnv {
  const issues: EnvIssue[] = [];

  for (const name of Object.keys(raw)) {
    if (name.startsWith("NEXT_PUBLIC_") && SECRET_NAME_PATTERN.test(name)) {
      issues.push({
        variable: name,
        message: "secrets must never use the NEXT_PUBLIC_ prefix, which exposes them to browsers",
      });
    }
  }

  const parsed = rawSchema.safeParse(raw);
  if (!parsed.success) {
    for (const issue of parsed.error.issues) {
      issues.push({ variable: String(issue.path[0] ?? "environment"), message: issue.message });
    }
    throw new EnvValidationError(issues);
  }

  const env = parsed.data;
  const environment = env.VERBUMART_ENV;

  if (env.VERCEL_ENV !== undefined) {
    const expected = VERCEL_TO_VERBUMART[env.VERCEL_ENV];
    if (expected === undefined) {
      issues.push({ variable: "VERCEL_ENV", message: "is not a known Vercel environment" });
    } else if (expected !== environment) {
      // Guards against preview deployments receiving production credentials and vice versa.
      issues.push({
        variable: "VERBUMART_ENV",
        message: `must be "${expected}" on a Vercel ${env.VERCEL_ENV} deployment; environment mappings are crossed`,
      });
    }
  }

  const url = env.NEXT_PUBLIC_SUPABASE_URL;
  const key = env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;

  if ((url === undefined) !== (key === undefined)) {
    issues.push({
      variable: url === undefined ? "NEXT_PUBLIC_SUPABASE_URL" : "NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY",
      message: "Supabase URL and publishable key must be set together",
    });
  }

  if (DEPLOYED.has(environment)) {
    if (url === undefined) {
      issues.push({ variable: "NEXT_PUBLIC_SUPABASE_URL", message: `is required in ${environment}` });
    } else if (!url.startsWith("https://")) {
      issues.push({ variable: "NEXT_PUBLIC_SUPABASE_URL", message: `must use https in ${environment}` });
    }
  }

  if (key !== undefined && (key.startsWith("sb_secret_") || jwtRole(key) === "service_role")) {
    issues.push({
      variable: "NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY",
      message: "holds a secret or service-role key; use the publishable (or anon) key",
    });
  }

  if (issues.length > 0) throw new EnvValidationError(issues);

  return {
    environment,
    siteUrl: env.NEXT_PUBLIC_SITE_URL?.replace(/\/+$/, "") ?? null,
    supabase:
      url !== undefined && key !== undefined ? { url: url.replace(/\/+$/, ""), publishableKey: key } : null,
  };
}
