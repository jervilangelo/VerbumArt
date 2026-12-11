/**
 * The §8 error model. Domain code throws ApiError; route handlers and server actions translate it
 * into `{error:{code,message,requestId,fields?}}` or a form state. Unknown failures become 500s
 * with no internal detail.
 */
export class ApiError extends Error {
  readonly status: number;
  readonly code: string;
  readonly fields: Record<string, string> | undefined;

  constructor(status: number, code: string, message: string, fields?: Record<string, string>) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.code = code;
    this.fields = fields;
  }
}

interface PostgrestLikeError {
  code?: string;
  message?: string;
  details?: string | null;
}

const PT_STATUS = /^PT([1-5]\d{2})$/;

/**
 * Translate a PostgREST/Postgres error. RPCs raise SQLSTATE PTnnn with a snake_case code as the
 * message and safe human text as the detail; everything else is internal.
 */
export function fromPostgrestError(error: PostgrestLikeError): ApiError {
  const match = PT_STATUS.exec(error.code ?? "");
  if (match?.[1] && error.message && /^[a-z_]+$/.test(error.message)) {
    return new ApiError(
      Number(match[1]),
      error.message,
      error.details || "The request could not be completed.",
    );
  }
  if (error.code === "42501") {
    return new ApiError(403, "forbidden", "You do not have access to this resource.");
  }
  if (error.code === "PGRST116") {
    return new ApiError(404, "not_found", "No such resource.");
  }
  return new ApiError(500, "internal_error", "Something went wrong. Try again.");
}

export function isApiError(value: unknown): value is ApiError {
  return value instanceof ApiError;
}
