import type { EmailOtpType } from "@supabase/supabase-js";

import { safeRedirectPath } from "@/lib/auth/redirect";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

const OTP_TYPES = new Set<EmailOtpType>([
  "signup",
  "invite",
  "magiclink",
  "recovery",
  "email_change",
  "email",
]);

/**
 * Email links land here (§8 GET /auth/callback): a PKCE `code` from Supabase's verify endpoint, or a
 * `token_hash` from a custom email template. Either way the session is set in cookies and the user
 * is sent on with a 303 to a validated local path.
 */
export async function GET(request: Request): Promise<Response> {
  const url = new URL(request.url);
  const next = safeRedirectPath(url.searchParams.get("next"));
  const failure = (reason: string) =>
    Response.redirect(new URL(`/auth?error=${reason}&next=${encodeURIComponent(next)}`, url.origin), 303);

  const supabase = await createSupabaseServerClient();
  const code = url.searchParams.get("code");
  const tokenHash = url.searchParams.get("token_hash");
  const type = url.searchParams.get("type") as EmailOtpType | null;

  if (code) {
    const { error } = await supabase.auth.exchangeCodeForSession(code);
    // A missing code verifier means the link was opened in a different browser than the request.
    if (error) return failure(error.code === "bad_code_verifier" ? "different_browser" : "link_invalid");
  } else if (tokenHash && type && OTP_TYPES.has(type)) {
    const { error } = await supabase.auth.verifyOtp({ token_hash: tokenHash, type });
    if (error) return failure("link_invalid");
  } else {
    return failure(url.searchParams.get("error_code") === "otp_expired" ? "link_expired" : "link_invalid");
  }

  const response = Response.redirect(new URL(next, url.origin), 303);
  response.headers.set("Cache-Control", "no-store");
  return response;
}
