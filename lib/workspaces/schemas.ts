import { z } from "zod";

import { FONT_IDS, LOGO_CONTENT_TYPES, MAX_LOGO_BYTES, WATERMARK_POSITIONS } from "@/lib/branding/options";

import { ROLES } from "./roles";

/**
 * Request contracts (schema version 1) shared by REST route handlers and server actions. The
 * database re-validates everything; these give fast, field-level feedback and reject unknown keys.
 */

export const slugSchema = z
  .string()
  .trim()
  .toLowerCase()
  .regex(/^[a-z0-9](?:[a-z0-9-]{1,46}[a-z0-9])$/, {
    error: "Use 3 to 48 lowercase letters, digits and hyphens, starting and ending with a letter or digit.",
  });

export const nameSchema = z
  .string()
  .trim()
  .min(1, { error: "Enter a name." })
  .max(80, { error: "Use at most 80 characters." });

export const timezoneSchema = z
  .string()
  .min(1)
  .max(64)
  .refine(
    (value) => {
      try {
        new Intl.DateTimeFormat("en", { timeZone: value });
        return true;
      } catch {
        return false;
      }
    },
    { error: "Choose an IANA time zone such as Asia/Manila." },
  );

const version = z.int().positive();
const role = z.enum(ROLES, { error: "Choose viewer, editor, admin or owner." });
const hexColor = z.string().regex(/^#[0-9A-Fa-f]{6}$/, { error: "Use a hex colour such as #201D18." });

export const createWorkspaceInput = z.strictObject({
  name: nameSchema,
  slug: slugSchema,
  timezone: timezoneSchema,
});

export const updateWorkspaceInput = z.strictObject({
  name: nameSchema,
  timezone: timezoneSchema,
  version,
});

export const deleteWorkspaceInput = z.strictObject({
  confirmSlug: z.string().max(64),
});

export const updateMemberInput = z
  .strictObject({ role, canPublish: z.boolean(), version })
  .refine((value) => !value.canPublish || value.role === "editor", {
    error: "Only editors receive a separate publishing grant.",
    path: ["canPublish"],
  });

export const createInviteInput = z
  .strictObject({
    email: z.email({ error: "Enter a valid email address." }).max(254).trim(),
    role,
    canPublish: z.boolean().default(false),
  })
  .refine((value) => !value.canPublish || value.role === "editor", {
    error: "Only editors receive a separate publishing grant.",
    path: ["canPublish"],
  });

export const acceptInviteInput = z.strictObject({
  token: z.string().regex(/^[A-Za-z0-9_-]{43}$/, { error: "This invitation link is not valid." }),
});

export const brandingInput = z.strictObject({
  palette: z.strictObject({ ink: hexColor, paper: hexColor, accent: hexColor.optional() }),
  typography: z.strictObject({ quote: z.enum(FONT_IDS), attribution: z.enum(FONT_IDS) }),
  watermark: z.strictObject({
    text: z.string().trim().min(1).max(80).nullable().optional(),
    position: z.enum(WATERMARK_POSITIONS),
  }),
  logoUploadId: z.uuid().nullable().optional(),
});

export const activateBrandingInput = z.strictObject({
  policyVersion: version,
});

export const uploadReservationInput = z.strictObject({
  purpose: z.literal("logo"),
  contentType: z.enum(LOGO_CONTENT_TYPES, { error: "Upload a PNG, JPEG or WebP image." }),
  size: z.int().min(1).max(MAX_LOGO_BYTES, { error: "Logos must be at most 2 MB." }),
  sha256: z
    .string()
    .regex(/^[0-9a-f]{64}$/i, { error: "Provide the SHA-256 checksum as 64 hex characters." })
    .transform((value) => value.toLowerCase()),
});

export const updateProfileInput = z.strictObject({
  displayName: nameSchema,
  locale: z.string().regex(/^[a-z]{2,3}(-[A-Z]{2})?$/, { error: 'Use a locale such as "en" or "en-PH".' }),
  version,
});

export type CreateWorkspaceInput = z.infer<typeof createWorkspaceInput>;
export type UpdateWorkspaceInput = z.infer<typeof updateWorkspaceInput>;
export type UpdateMemberInput = z.infer<typeof updateMemberInput>;
export type CreateInviteInput = z.infer<typeof createInviteInput>;
export type BrandingInput = z.infer<typeof brandingInput>;
export type UploadReservationInput = z.infer<typeof uploadReservationInput>;
export type UpdateProfileInput = z.infer<typeof updateProfileInput>;
