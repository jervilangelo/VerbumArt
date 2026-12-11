import "server-only";

import type { PostgrestSingleResponse } from "@supabase/supabase-js";

import { ApiError, fromPostgrestError } from "@/lib/http/errors";
import type { Json } from "@/lib/supabase/database.types";
import type { AppSupabaseClient } from "@/lib/supabase/server";

import { NEAR_DUPLICATE_THRESHOLD, tokenSimilarity } from "./normalize";
import type {
  CreateSourceInput,
  QuoteInput,
  QuoteListQuery,
  ReviseQuoteInput,
  UpdateSourceInput,
} from "./schemas";
import { buildVerification, type VerificationInput } from "./verification";

/**
 * Quotation domain services. Runs as the signed-in user under RLS; RPCs authorize every write.
 */

function check<T>(result: PostgrestSingleResponse<T>): T {
  if (result.error) throw fromPostgrestError(result.error);
  return result.data;
}

/** Includes a defaulted RPC argument only when it has a value, so SQL applies its default. */
function optional<K extends string>(key: K, value: string | null | undefined): Partial<Record<K, string>> {
  return value ? ({ [key]: value } as Record<K, string>) : {};
}

/**
 * Passes SQL NULL for a nullable RPC argument. Generated types describe every argument as
 * non-null, but PostgREST and these functions accept NULL where the migration allows it.
 */
function sqlNull(value: string | null | undefined): string {
  return value ?? (null as unknown as string);
}

const asObject = (value: Json): Record<string, unknown> =>
  value !== null && typeof value === "object" && !Array.isArray(value) ? value : {};
const asStrings = (value: Json): string[] =>
  Array.isArray(value) ? value.filter((v): v is string => typeof v === "string") : [];

// --- Sources -----------------------------------------------------------------------------------

export interface SourceView {
  id: string;
  name: string;
  adapter: string;
  baseUrl: string | null;
  accessMode: "manual" | "feed" | "api" | "permitted_automation";
  permissions: { automatedAccess: string; reuse: string; evidenceUrl?: string; notes?: string };
  enabled: boolean;
  checkedAt: string | null;
  version: number;
}

type SourceRow = {
  id: string;
  name: string;
  adapter: string;
  base_url: string | null;
  access_mode: string;
  permissions: Json;
  enabled: boolean;
  checked_at: string | null;
  version: number;
};

function toSource(row: SourceRow): SourceView {
  const permissions = asObject(row.permissions);
  return {
    id: row.id,
    name: row.name,
    adapter: row.adapter,
    baseUrl: row.base_url,
    accessMode: row.access_mode as SourceView["accessMode"],
    permissions: {
      automatedAccess: String(permissions.automatedAccess ?? "unknown"),
      reuse: String(permissions.reuse ?? "unknown"),
      ...(typeof permissions.evidenceUrl === "string" ? { evidenceUrl: permissions.evidenceUrl } : {}),
      ...(typeof permissions.notes === "string" ? { notes: permissions.notes } : {}),
    },
    enabled: row.enabled,
    checkedAt: row.checked_at,
    version: row.version,
  };
}

const SOURCE_COLUMNS = "id, name, adapter, base_url, access_mode, permissions, enabled, checked_at, version";

export async function listSources(supabase: AppSupabaseClient, workspaceId: string): Promise<SourceView[]> {
  const rows = check(
    await supabase
      .from("quotation_sources")
      .select(SOURCE_COLUMNS)
      .eq("workspace_id", workspaceId)
      .order("name"),
  );
  return rows.map(toSource);
}

function permissionsJson(p: CreateSourceInput["permissions"]): Json {
  return {
    automatedAccess: p.automatedAccess,
    reuse: p.reuse,
    ...(p.evidenceUrl ? { evidenceUrl: p.evidenceUrl } : {}),
    ...(p.notes ? { notes: p.notes } : {}),
  };
}

export async function createSource(
  supabase: AppSupabaseClient,
  workspaceId: string,
  input: CreateSourceInput,
) {
  const row = check(
    await supabase.rpc("create_quotation_source", {
      p_workspace_id: workspaceId,
      p_name: input.name,
      p_adapter: input.adapter,
      p_base_url: sqlNull(input.baseUrl),
      p_access_mode: input.accessMode,
      p_permissions: permissionsJson(input.permissions),
    }),
  );
  return toSource(row);
}

export async function updateSource(
  supabase: AppSupabaseClient,
  workspaceId: string,
  sourceId: string,
  input: UpdateSourceInput,
): Promise<SourceView> {
  const existing = check(
    await supabase
      .from("quotation_sources")
      .select("id")
      .eq("id", sourceId)
      .eq("workspace_id", workspaceId)
      .maybeSingle(),
  );
  if (existing === null) throw new ApiError(404, "source_not_found", "No such source.");
  const row = check(
    await supabase.rpc("update_quotation_source", {
      p_source_id: sourceId,
      p_expected_version: input.version,
      p_name: input.name,
      p_base_url: sqlNull(input.baseUrl),
      p_access_mode: input.accessMode,
      p_permissions: permissionsJson(input.permissions),
      p_enabled: input.enabled,
    }),
  );
  return toSource(row);
}

// --- Quotations --------------------------------------------------------------------------------

export interface QuoteSummary {
  id: string;
  rawText: string;
  claimedAuthor: string;
  work: string | null;
  edition: string | null;
  locator: string | null;
  topics: string[];
  verificationStatus: string | null;
  reuseStatus: string | null;
  eligible: boolean;
  blockReasons: string[];
  retired: boolean;
  createdAt: string;
}

type OverviewRow = {
  id: string | null;
  raw_text: string | null;
  claimed_author: string | null;
  work: string | null;
  edition: string | null;
  locator: string | null;
  topics: Json;
  verification_status: string | null;
  reuse_status: string | null;
  eligible: boolean | null;
  block_reasons: string[] | null;
  retired_at: string | null;
  created_at: string | null;
};

const OVERVIEW_COLUMNS =
  "id, raw_text, claimed_author, work, edition, locator, topics, verification_status, reuse_status, eligible, block_reasons, retired_at, created_at";

function toSummary(row: OverviewRow): QuoteSummary {
  return {
    id: row.id ?? "",
    rawText: row.raw_text ?? "",
    claimedAuthor: row.claimed_author ?? "",
    work: row.work,
    edition: row.edition,
    locator: row.locator,
    topics: asStrings(row.topics),
    verificationStatus: row.verification_status,
    reuseStatus: row.reuse_status,
    eligible: row.eligible === true,
    blockReasons: row.block_reasons ?? [],
    retired: row.retired_at !== null,
    createdAt: row.created_at ?? "",
  };
}

/** Opaque keyset cursor over (created_at desc, id desc). */
export function encodeCursor(row: { createdAt: string; id: string }): string {
  return Buffer.from(JSON.stringify([row.createdAt, row.id]), "utf8").toString("base64url");
}

export function decodeCursor(cursor: string): { createdAt: string; id: string } {
  try {
    const [createdAt, id] = JSON.parse(Buffer.from(cursor, "base64url").toString("utf8")) as unknown[];
    if (
      typeof createdAt === "string" &&
      !Number.isNaN(Date.parse(createdAt)) &&
      typeof id === "string" &&
      /^[0-9a-f-]{36}$/.test(id)
    ) {
      return { createdAt, id };
    }
  } catch {
    // fall through
  }
  throw new ApiError(400, "invalid_cursor", "The page cursor is not valid.");
}

export async function listQuotes(
  supabase: AppSupabaseClient,
  workspaceId: string,
  query: QuoteListQuery,
): Promise<{ data: QuoteSummary[]; nextCursor?: string }> {
  let request = supabase.from("quotation_overview").select(OVERVIEW_COLUMNS).eq("workspace_id", workspaceId);

  if (query.filter === "retired") {
    request = request.not("retired_at", "is", null).not("block_reasons", "cs", "{superseded}");
  } else {
    request = request.is("retired_at", null);
    if (query.filter === "eligible") request = request.eq("eligible", true);
    if (query.filter === "review") request = request.eq("eligible", false);
  }
  if (query.cursor) {
    const { createdAt, id } = decodeCursor(query.cursor);
    request = request.or(`created_at.lt.${createdAt},and(created_at.eq.${createdAt},id.lt.${id})`);
  }

  const rows = check(
    await request
      .order("created_at", { ascending: false })
      .order("id", { ascending: false })
      .limit(query.limit + 1),
  );
  const page = rows.slice(0, query.limit).map(toSummary);
  const last = page.at(-1);
  return rows.length > query.limit && last ? { data: page, nextCursor: encodeCursor(last) } : { data: page };
}

export interface DuplicateHints {
  exact: { id: string; rawText: string }[];
  near: { id: string; rawText: string; similarity: number }[];
}

/** §4.2: exact fingerprint matches, and near matches at ≥0.90 token similarity for review. */
export async function duplicateHints(
  supabase: AppSupabaseClient,
  workspaceId: string,
  quote: { id: string; rawText: string; normalizedHash: string },
): Promise<DuplicateHints> {
  const exact = check(
    await supabase
      .from("quotations")
      .select("id, raw_text")
      .eq("workspace_id", workspaceId)
      .eq("normalized_hash", quote.normalizedHash)
      .neq("id", quote.id)
      .is("retired_at", null)
      .limit(10),
  );
  const recent = check(
    await supabase
      .from("quotations")
      .select("id, raw_text, normalized_hash")
      .eq("workspace_id", workspaceId)
      .is("retired_at", null)
      .neq("id", quote.id)
      .order("created_at", { ascending: false })
      .limit(500),
  );
  const near = recent
    .filter((row) => row.normalized_hash !== quote.normalizedHash)
    .map((row) => ({
      id: row.id,
      rawText: row.raw_text,
      similarity: tokenSimilarity(row.raw_text, quote.rawText),
    }))
    .filter((row) => row.similarity >= NEAR_DUPLICATE_THRESHOLD)
    .sort((a, b) => b.similarity - a.similarity)
    .slice(0, 10);
  return { exact: exact.map((row) => ({ id: row.id, rawText: row.raw_text })), near };
}

export async function createQuote(supabase: AppSupabaseClient, workspaceId: string, input: QuoteInput) {
  const row = check(
    await supabase.rpc("create_quotation", {
      p_workspace_id: workspaceId,
      p_source_id: input.sourceId,
      p_raw_text: input.rawText,
      p_claimed_author: input.claimedAuthor,
      ...optional("p_work", input.work),
      ...optional("p_edition", input.edition),
      ...optional("p_locator", input.locator),
      ...optional("p_source_url", input.sourceUrl),
      p_language: input.language,
      p_topics: input.topics,
    }),
  );
  const hints = await duplicateHints(supabase, workspaceId, {
    id: row.id,
    rawText: row.raw_text,
    normalizedHash: row.normalized_hash,
  });
  return { id: row.id, duplicates: hints };
}

async function assertQuoteInWorkspace(supabase: AppSupabaseClient, workspaceId: string, quoteId: string) {
  const row = check(
    await supabase
      .from("quotations")
      .select("id, raw_text, claimed_author, work")
      .eq("id", quoteId)
      .eq("workspace_id", workspaceId)
      .maybeSingle(),
  );
  if (row === null) throw new ApiError(404, "quote_not_found", "No such quotation.");
  return row;
}

export async function reviseQuote(
  supabase: AppSupabaseClient,
  workspaceId: string,
  quoteId: string,
  input: ReviseQuoteInput,
) {
  await assertQuoteInWorkspace(supabase, workspaceId, quoteId);
  const row = check(
    await supabase.rpc("revise_quotation", {
      p_quote_id: quoteId,
      p_raw_text: input.rawText,
      p_claimed_author: input.claimedAuthor,
      ...optional("p_work", input.work),
      ...optional("p_edition", input.edition),
      ...optional("p_locator", input.locator),
      ...optional("p_source_url", input.sourceUrl),
      p_language: input.language,
      p_topics: input.topics,
    }),
  );
  return { id: row.id };
}

export async function retireQuote(
  supabase: AppSupabaseClient,
  workspaceId: string,
  quoteId: string,
  reason: string,
) {
  await assertQuoteInWorkspace(supabase, workspaceId, quoteId);
  check(await supabase.rpc("retire_quotation", { p_quote_id: quoteId, p_reason: reason }));
}

export async function verifyQuote(
  supabase: AppSupabaseClient,
  workspaceId: string,
  quoteId: string,
  input: VerificationInput,
) {
  const quote = await assertQuoteInWorkspace(supabase, workspaceId, quoteId);
  const record = buildVerification(
    { rawText: quote.raw_text, claimedAuthor: quote.claimed_author, work: quote.work },
    input,
  );
  const row = check(
    await supabase.rpc("record_quote_verification", {
      p_quote_id: quoteId,
      p_status: record.status,
      p_display_text: sqlNull(record.displayText),
      p_citation: record.citation as Json,
      p_evidence: record.evidence as Json,
      p_reuse_status: record.reuseStatus,
      p_scope: record.scope as Json,
      p_verifier_version: record.verifierVersion,
    }),
  );
  return { id: row.id, status: row.status, comparison: record.comparison };
}

// --- Detail --------------------------------------------------------------------------------------

export interface VerificationView {
  id: string;
  status: string;
  displayText: string | null;
  citation: Record<string, unknown>;
  evidence: Record<string, unknown>;
  reuseStatus: string;
  scope: Record<string, unknown>;
  checkedAt: string;
  reviewerName: string | null;
  verifierVersion: string;
}

export interface QuoteDetail extends QuoteSummary {
  sourceId: string;
  sourceName: string;
  sourceUrl: string | null;
  externalKey: string | null;
  language: string;
  retrievedAt: string;
  retiredReason: string | null;
  supersedesId: string | null;
  supersededById: string | null;
  authorName: string | null;
  verifications: VerificationView[];
}

export async function getQuote(
  supabase: AppSupabaseClient,
  workspaceId: string,
  quoteId: string,
): Promise<QuoteDetail> {
  const quote = check(
    await supabase
      .from("quotations")
      .select(
        "id, source_id, author_id, source_url, external_key, language, retrieved_at, retired_reason, supersedes_id",
      )
      .eq("id", quoteId)
      .eq("workspace_id", workspaceId)
      .maybeSingle(),
  );
  if (quote === null) throw new ApiError(404, "quote_not_found", "No such quotation.");

  const [overview, source, author, successor, verifications] = await Promise.all([
    supabase.from("quotation_overview").select(OVERVIEW_COLUMNS).eq("id", quoteId).single(),
    supabase.from("quotation_sources").select("name").eq("id", quote.source_id).single(),
    quote.author_id
      ? supabase.from("authors").select("display_name").eq("id", quote.author_id).maybeSingle()
      : Promise.resolve({ data: null, error: null }),
    supabase
      .from("quotations")
      .select("id")
      .eq("workspace_id", workspaceId)
      .eq("supersedes_id", quoteId)
      .maybeSingle(),
    supabase
      .from("quotation_verifications")
      .select(
        "id, status, display_text, resolved_citation, evidence, reuse_status, scope, checked_at, reviewer_id, verifier_version",
      )
      .eq("quote_id", quoteId)
      .order("seq", { ascending: false })
      .limit(50),
  ]);
  const rows = check(verifications);
  const reviewerIds = [...new Set(rows.map((r) => r.reviewer_id).filter((id): id is string => id !== null))];
  const reviewers = reviewerIds.length
    ? check(await supabase.from("profiles").select("id, display_name").in("id", reviewerIds))
    : [];
  const names = new Map(reviewers.map((r) => [r.id, r.display_name]));

  return {
    ...toSummary(check(overview)),
    sourceId: quote.source_id,
    sourceName: check(source).name,
    sourceUrl: quote.source_url,
    externalKey: quote.external_key,
    language: quote.language,
    retrievedAt: quote.retrieved_at,
    retiredReason: quote.retired_reason,
    supersedesId: quote.supersedes_id,
    supersededById: check(successor)?.id ?? null,
    authorName: (author.data as { display_name: string } | null)?.display_name ?? null,
    verifications: rows.map((r) => ({
      id: r.id,
      status: r.status,
      displayText: r.display_text,
      citation: asObject(r.resolved_citation),
      evidence: asObject(r.evidence),
      reuseStatus: r.reuse_status,
      scope: asObject(r.scope),
      checkedAt: r.checked_at,
      reviewerName: r.reviewer_id ? (names.get(r.reviewer_id) ?? null) : null,
      verifierVersion: r.verifier_version,
    })),
  };
}
