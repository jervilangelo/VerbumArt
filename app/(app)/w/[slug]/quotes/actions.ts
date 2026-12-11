"use server";

import { refresh } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";

import { requirePageUser } from "@/lib/auth/session";
import { formValues, parseForm, runAction, type ActionState } from "@/lib/forms/action-state";
import { ApiError } from "@/lib/http/errors";
import {
  createSourceInput,
  quoteInput,
  retireQuoteInput,
  reviseQuoteInput,
  updateSourceInput,
} from "@/lib/quotes/schemas";
import {
  createQuote,
  createSource,
  retireQuote,
  reviseQuote,
  updateSource,
  verifyQuote,
} from "@/lib/quotes/service";
import { verificationInput } from "@/lib/quotes/verification";
import { requireMembership } from "@/lib/workspaces/service";

const scope = z.object({ workspaceId: z.uuid(), slug: z.string().min(1).max(64) });

async function context(formData: FormData) {
  const { workspaceId, slug } = parseForm(scope, formValues(formData));
  const { supabase, user } = await requirePageUser(`/w/${slug}/quotes`);
  await requireMembership(supabase, user.id, workspaceId);
  return { supabase, workspaceId, slug };
}

function uuidField(formData: FormData, name: string): string {
  const parsed = z.uuid().safeParse(formData.get(name));
  if (!parsed.success) throw new ApiError(404, "not_found", "That item no longer exists.");
  return parsed.data;
}

const text = (formData: FormData, name: string) => String(formData.get(name) ?? "");
const topics = (formData: FormData) =>
  text(formData, "topics")
    .split(",")
    .map((t) => t.trim().toLowerCase())
    .filter(Boolean);

function quoteFields(formData: FormData) {
  return {
    rawText: text(formData, "rawText"),
    claimedAuthor: text(formData, "claimedAuthor"),
    work: text(formData, "work"),
    edition: text(formData, "edition"),
    locator: text(formData, "locator"),
    sourceUrl: text(formData, "sourceUrl"),
    language: text(formData, "language") || "en",
    topics: topics(formData),
  };
}

export async function createQuoteAction(_previous: ActionState, formData: FormData): Promise<ActionState> {
  const result = await runAction(async () => {
    const { supabase, workspaceId } = await context(formData);
    const input = parseForm(quoteInput, { sourceId: text(formData, "sourceId"), ...quoteFields(formData) });
    return createQuote(supabase, workspaceId, input);
  }, "Quotation added. Verify it against an edition before it can be used.");
  if (result.status === "success") refresh();
  return result;
}

export async function reviseQuoteAction(_previous: ActionState, formData: FormData): Promise<ActionState> {
  let target: string | null = null;
  const result = await runAction(async () => {
    const { supabase, workspaceId, slug } = await context(formData);
    const { id } = await reviseQuote(
      supabase,
      workspaceId,
      uuidField(formData, "quoteId"),
      parseForm(reviseQuoteInput, quoteFields(formData)),
    );
    target = `/w/${slug}/quotes/${id}`;
  });
  if (target) redirect(target);
  return result;
}

export async function retireQuoteAction(_previous: ActionState, formData: FormData): Promise<ActionState> {
  const result = await runAction(async () => {
    const { supabase, workspaceId } = await context(formData);
    const { reason } = parseForm(retireQuoteInput, { reason: text(formData, "reason") });
    await retireQuote(supabase, workspaceId, uuidField(formData, "quoteId"), reason);
  }, "Quotation retired. It will not be selected again.");
  if (result.status === "success") refresh();
  return result;
}

export async function verifyQuoteAction(_previous: ActionState, formData: FormData): Promise<ActionState> {
  const result = await runAction(async () => {
    const { supabase, workspaceId } = await context(formData);
    const year = text(formData, "editionYear").trim();
    const editionTitle = text(formData, "editionTitle").trim();
    const input = parseForm(verificationInput, {
      outcome: text(formData, "outcome"),
      ...(text(formData, "excerpt").trim() ? { excerpt: text(formData, "excerpt") } : {}),
      ...(editionTitle
        ? {
            edition: {
              title: editionTitle,
              publisher: text(formData, "editionPublisher"),
              ...(year ? { year: Number(year) } : {}),
              translator: text(formData, "translator"),
              translation: formData.get("translation") === "on",
              modernized: formData.get("modernized") === "on",
            },
          }
        : {}),
      locator: text(formData, "locator"),
      authorConfirmed: formData.get("authorConfirmed") === "on",
      ...(text(formData, "evidenceUrl").trim() ? { evidenceUrl: text(formData, "evidenceUrl").trim() } : {}),
      reuseStatus: text(formData, "reuseStatus"),
      reuseNote: text(formData, "reuseNote"),
      derivativeRightsCleared: formData.get("derivativeRightsCleared") === "on",
      jurisdiction: text(formData, "jurisdiction"),
      rationale: text(formData, "rationale"),
    });
    return verifyQuote(supabase, workspaceId, uuidField(formData, "quoteId"), input);
  }, "Verification recorded.");
  if (result.status === "success") refresh();
  return result;
}

function sourceFields(formData: FormData) {
  return {
    name: text(formData, "name"),
    baseUrl: text(formData, "baseUrl"),
    accessMode: text(formData, "accessMode"),
    permissions: {
      automatedAccess: text(formData, "automatedAccess"),
      reuse: text(formData, "reuse"),
      evidenceUrl: text(formData, "evidenceUrl"),
      notes: text(formData, "notes"),
    },
  };
}

export async function createSourceAction(_previous: ActionState, formData: FormData): Promise<ActionState> {
  const result = await runAction(async () => {
    const { supabase, workspaceId } = await context(formData);
    await createSource(
      supabase,
      workspaceId,
      parseForm(createSourceInput, { adapter: "manual", ...sourceFields(formData) }),
    );
  }, "Source added.");
  if (result.status === "success") refresh();
  return result;
}

export async function updateSourceAction(_previous: ActionState, formData: FormData): Promise<ActionState> {
  const result = await runAction(async () => {
    const { supabase, workspaceId } = await context(formData);
    await updateSource(
      supabase,
      workspaceId,
      uuidField(formData, "sourceId"),
      parseForm(updateSourceInput, {
        ...sourceFields(formData),
        enabled: formData.get("enabled") === "on",
        version: Number(formData.get("version")),
      }),
    );
  }, "Source saved.");
  if (result.status === "success") refresh();
  return result;
}
