import { ApiError } from "@/lib/http/errors";

/** Supabase Auth error codes translated into calm, specific messages (brand voice §14). */
const MESSAGES: Record<string, [number, string]> = {
  invalid_credentials: [401, "The email or password is incorrect."],
  email_not_confirmed: [403, "Confirm your email address first. Check your inbox for the link."],
  weak_password: [422, "Choose a stronger password: longer, and not a common phrase."],
  same_password: [422, "Choose a password you have not used for this account."],
  over_email_send_rate_limit: [429, "Too many emails were sent. Wait a few minutes and try again."],
  over_request_rate_limit: [429, "Too many attempts. Wait a few minutes and try again."],
  signup_disabled: [403, "New accounts are not being accepted right now."],
  email_address_invalid: [422, "That email address cannot be used."],
  user_banned: [403, "This account is suspended."],
};

export function fromAuthError(error: { code?: string | undefined; status?: number | undefined }): ApiError {
  const known = error.code ? MESSAGES[error.code] : undefined;
  if (known) return new ApiError(known[0], error.code ?? "auth_error", known[1]);
  if (error.status === 429)
    return new ApiError(429, "rate_limited", "Too many attempts. Wait a few minutes and try again.");
  return new ApiError(503, "auth_unavailable", "Sign-in is unavailable right now. Try again shortly.");
}

/** Messages for errors passed back from the email-link callback. */
export const CALLBACK_ERRORS: Record<string, string> = {
  link_expired: "That link has expired. Request a new one below.",
  link_invalid: "That link is not valid. Request a new one below.",
  different_browser: "Open the link in the same browser you used to request it, or request a new one here.",
};
