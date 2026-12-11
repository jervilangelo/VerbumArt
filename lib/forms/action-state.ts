import "server-only";

import { unstable_rethrow } from "next/navigation";
import type { z } from "zod";

import { ApiError } from "@/lib/http/errors";
import { parseInput } from "@/lib/http/handler";

/** Result of a server action, rendered by useActionState forms. */
export type ActionState<T = unknown> =
  | { status: "idle" }
  | { status: "success"; message?: string; data?: T }
  | { status: "error"; code: string; message: string; fields?: Record<string, string> };

/** Domain error codes that belong to a specific form field. */
const FIELD_FOR_CODE: Record<string, string> = {
  slug_taken: "slug",
  invalid_slug: "slug",
  invalid_name: "name",
  invalid_timezone: "timezone",
  invalid_email: "email",
  already_member: "email",
  invalid_display_name: "displayName",
  invalid_locale: "locale",
  confirmation_mismatch: "confirmSlug",
  invalid_publisher: "canPublish",
};

/**
 * Runs a server action body and converts failures into form state. Next.js navigation errors
 * (redirect, notFound) are rethrown untouched.
 */
export async function runAction<T>(body: () => Promise<T>, successMessage?: string): Promise<ActionState<T>> {
  try {
    const data = await body();
    return { status: "success", data, ...(successMessage ? { message: successMessage } : {}) };
  } catch (error) {
    unstable_rethrow(error);
    if (error instanceof ApiError) {
      const field = FIELD_FOR_CODE[error.code];
      const fields = error.fields ?? (field ? { [field]: error.message } : undefined);
      return { status: "error", code: error.code, message: error.message, ...(fields ? { fields } : {}) };
    }
    console.error(
      JSON.stringify({ event: "action.unhandled", error: error instanceof Error ? error.name : "unknown" }),
    );
    return { status: "error", code: "internal_error", message: "Something went wrong. Try again." };
  }
}

/** Reads named string fields from FormData; checkboxes become booleans. */
export function formValues(formData: FormData, booleans: readonly string[] = []): Record<string, unknown> {
  const values: Record<string, unknown> = {};
  for (const [key, value] of formData.entries()) {
    if (key.startsWith("$ACTION")) continue;
    if (typeof value === "string") values[key] = value;
  }
  for (const key of booleans) values[key] = formData.get(key) === "on" || formData.get(key) === "true";
  return values;
}

export function parseForm<T extends z.ZodType>(schema: T, values: Record<string, unknown>): z.infer<T> {
  return parseInput(schema, values);
}
