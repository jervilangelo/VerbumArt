import "server-only";

import { parseServerEnv, type ServerEnv } from "./schema";

let cached: ServerEnv | undefined;

/**
 * The validated server environment. Validated once at startup by instrumentation.ts and cached.
 * Throws EnvValidationError when the configuration is invalid.
 */
export function getServerEnv(): ServerEnv {
  cached ??= parseServerEnv(process.env);
  return cached;
}
