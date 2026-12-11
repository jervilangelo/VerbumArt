import { z } from "zod";

/**
 * Workspace configuration import contract, schema version 1 (MASTER_PLAN §7). Secrets never
 * appear here: connections, models and credentials are references resolved server-side.
 * Imports are always disabled for publishing until an operator registers a connection.
 */

const FONTS = [
  "source-serif-4",
  "source-sans-3",
  "eb-garamond",
  "libre-baskerville",
  "lora",
  "cormorant-garamond",
] as const;
const hex = z.string().regex(/^#[0-9A-Fa-f]{6}$/);
const tz = z.string().refine(
  (value) => {
    try {
      new Intl.DateTimeFormat("en", { timeZone: value });
      return true;
    } catch {
      return false;
    }
  },
  { error: "must be an IANA time zone" },
);
const reference = z
  .string()
  .regex(/^[a-z0-9][a-z0-9_.-]{0,63}$/)
  .nullable();

export const workspaceConfigSchema = z.strictObject({
  schemaVersion: z.literal(1),
  workspace: z.strictObject({
    slug: z.string().regex(/^[a-z0-9](?:[a-z0-9-]{1,46}[a-z0-9])$/),
    name: z.string().min(1).max(80),
    timezone: tz,
  }),
  branding: z.strictObject({
    logoAsset: reference,
    fonts: z.strictObject({ quote: z.enum(FONTS), attribution: z.enum(FONTS) }),
    colors: z.strictObject({ ink: hex, paper: hex, accent: hex.optional() }),
    watermark: z.strictObject({
      text: z.string().min(1).max(80).nullable(),
      position: z.enum(["none", "bottom-right", "bottom-left", "top-right", "top-left"]),
    }),
  }),
  quotes: z.strictObject({
    providers: z
      .array(
        z.strictObject({
          id: z.string().regex(/^[a-z0-9-]{1,64}$/),
          url: z.url({ protocol: /^https$/ }),
          access: z.enum(["manual", "feed", "api", "permitted_automation"]),
        }),
      )
      .max(10),
    topics: z.array(z.string().regex(/^[a-z][a-z0-9 -]{0,39}$/)).max(20),
  }),
  artwork: z.strictObject({
    providers: z.array(z.enum(["aic", "cleveland", "met", "commons"])).min(1),
    prefer: z.array(z.string().regex(/^[a-z][a-z0-9 -]{0,39}$/)).max(10),
    licenses: z.array(z.enum(["public-domain", "CC0-1.0"])).min(1),
    reuseCooldownDays: z.int().min(0).max(3650),
  }),
  poster: z.strictObject({
    template: z.string().regex(/^[a-z0-9-]{1,64}$/),
    size: z.strictObject({ width: z.int().min(320).max(4096), height: z.int().min(320).max(4096) }),
  }),
  publishing: z.strictObject({
    enabled: z.boolean(),
    mode: z.enum(["dry_run", "manual_approval", "autonomous", "batch"]),
    connections: z
      .array(z.strictObject({ platform: z.literal("facebook_page"), connectionRef: reference }))
      .max(5),
    schedules: z
      .array(
        z.strictObject({
          localTime: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/),
          timezone: tz,
          prepLeadMinutes: z.int().min(0).max(1440),
          graceMinutes: z.int().min(0).max(240),
        }),
      )
      .max(24),
    approval: z.strictObject({ required: z.boolean(), twoPerson: z.boolean() }),
  }),
  ai: z.strictObject({ provider: z.string().min(1).max(64), modelRef: reference, credentialRef: reference }),
  usage: z.strictObject({
    maxPostsPerDay: z.int().min(0).max(24),
    maxAiCallsPerRun: z.int().min(0).max(50),
    maxBatchSize: z.int().min(1).max(10),
    maxAiUsdPerMonth: z.number().min(0).max(10_000),
  }),
});

export type WorkspaceConfig = z.infer<typeof workspaceConfigSchema>;

/**
 * The policy stored on the workspace row: everything except identity and branding (which have
 * their own columns and revisions), with publishing forced off on import.
 */
export function toWorkspacePolicy(config: WorkspaceConfig) {
  return {
    schemaVersion: config.schemaVersion,
    quotes: config.quotes,
    artwork: config.artwork,
    poster: config.poster,
    publishing: { ...config.publishing, enabled: false },
    ai: config.ai,
    usage: config.usage,
  };
}

export function toBrandingRevision(config: WorkspaceConfig) {
  return {
    palette: config.branding.colors,
    typography: config.branding.fonts,
    watermark:
      config.branding.watermark.text === null
        ? { position: "none" }
        : { text: config.branding.watermark.text, position: config.branding.watermark.position },
  };
}
