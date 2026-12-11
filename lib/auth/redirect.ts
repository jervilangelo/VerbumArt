export const DEFAULT_AFTER_SIGN_IN = "/workspaces";

/**
 * Validate a post-authentication return path against local routes (§2). Anything that is not a
 * same-origin absolute path (protocol-relative URLs, backslash tricks, schemes, control characters,
 * auth callback loops) falls back to the default.
 */
export function safeRedirectPath(raw: string | null | undefined, fallback = DEFAULT_AFTER_SIGN_IN): string {
  if (typeof raw !== "string" || raw.length === 0 || raw.length > 512) return fallback;
  if (!raw.startsWith("/") || raw.startsWith("//") || raw.startsWith("/\\")) return fallback;
  if (/[\u0000-\u001f\u007f\\]/.test(raw)) return fallback;

  const base = "http://verbumart.invalid";
  let url: URL;
  try {
    url = new URL(raw, base);
  } catch {
    return fallback;
  }
  if (url.origin !== base) return fallback;
  if (url.pathname.startsWith("/api/")) return fallback;
  return `${url.pathname}${url.search}${url.hash}`;
}
