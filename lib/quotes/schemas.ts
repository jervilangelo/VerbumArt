import { z } from "zod";

/** Request contracts for quotation sources and quotations (schema version 1). */

const optionalText = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .transform((v) => (v === "" ? null : v))
    .nullable()
    .optional();

const httpsUrl = z
  .string()
  .trim()
  .max(512)
  .refine((v) => v === "" || /^https:\/\//.test(v), { error: "Use an https:// address." })
  .transform((v) => (v === "" ? null : v))
  .nullable()
  .optional();

const permission = z.enum(["unknown", "granted", "denied"]);

export const permissionsSchema = z.strictObject({
  automatedAccess: permission,
  reuse: permission,
  evidenceUrl: z
    .string()
    .trim()
    .max(512)
    .refine((v) => v === "" || /^https:\/\//.test(v), { error: "Use an https:// address." })
    .optional()
    .transform((v) => (v ? v : undefined)),
  notes: z
    .string()
    .trim()
    .max(1000)
    .optional()
    .transform((v) => (v ? v : undefined)),
});

const accessMode = z.enum(["manual", "feed", "api", "permitted_automation"]);

function automatedNeedsPermission(value: { accessMode: string; permissions: { automatedAccess: string } }) {
  return value.accessMode === "manual" || value.permissions.automatedAccess === "granted";
}

export const createSourceInput = z
  .strictObject({
    name: z.string().trim().min(1).max(80),
    adapter: z.enum(["manual", "puritan-paperbacks"]),
    baseUrl: httpsUrl,
    accessMode,
    permissions: permissionsSchema,
  })
  .refine(automatedNeedsPermission, {
    error: "Automated access needs recorded permission from the source.",
    path: ["accessMode"],
  });

export const updateSourceInput = z
  .strictObject({
    name: z.string().trim().min(1).max(80),
    baseUrl: httpsUrl,
    accessMode,
    permissions: permissionsSchema,
    enabled: z.boolean(),
    version: z.int().positive(),
  })
  .refine(automatedNeedsPermission, {
    error: "Automated access needs recorded permission from the source.",
    path: ["accessMode"],
  });

const topic = z
  .string()
  .trim()
  .toLowerCase()
  .regex(/^[a-z][a-z0-9 -]{0,39}$/, { error: "Use lowercase topics." });

export const quoteInput = z.strictObject({
  sourceId: z.uuid({ error: "Choose a source." }),
  rawText: z
    .string()
    .min(1, { error: "Enter the quotation." })
    .max(2000, { error: "Quotations are limited to 2000 characters and are never shortened." })
    .refine((v) => v.trim().length > 0, { error: "Enter the quotation." }),
  claimedAuthor: z.string().trim().min(1, { error: "Enter the author as cited." }).max(160),
  work: optionalText(300),
  edition: optionalText(300),
  locator: optionalText(120),
  sourceUrl: z
    .string()
    .trim()
    .max(1024)
    .refine((v) => v === "" || /^https?:\/\//.test(v), { error: "Use an http(s) address." })
    .transform((v) => (v === "" ? null : v))
    .nullable()
    .optional(),
  language: z
    .string()
    .trim()
    .regex(/^[a-z]{2,3}(-[A-Za-z0-9]{2,8})*$/, { error: "Use a language tag such as en." })
    .default("en"),
  topics: z.array(topic).max(10).default([]),
});

export const reviseQuoteInput = quoteInput.omit({ sourceId: true });

export const retireQuoteInput = z.strictObject({
  reason: z.string().trim().min(1, { error: "Give a reason." }).max(300),
});

export const QUOTE_FILTERS = ["current", "eligible", "review", "retired"] as const;

export const quoteListQuery = z.object({
  cursor: z.string().max(200).optional(),
  limit: z.coerce.number().int().min(1).max(50).default(20),
  filter: z.enum(QUOTE_FILTERS).default("current"),
});

export type CreateSourceInput = z.infer<typeof createSourceInput>;
export type UpdateSourceInput = z.infer<typeof updateSourceInput>;
export type QuoteInput = z.infer<typeof quoteInput>;
export type ReviseQuoteInput = z.infer<typeof reviseQuoteInput>;
export type QuoteListQuery = z.infer<typeof quoteListQuery>;
export type QuoteFilter = (typeof QUOTE_FILTERS)[number];
