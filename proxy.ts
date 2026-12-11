import type { NextRequest } from "next/server";

import { refreshSession } from "@/lib/supabase/proxy";

export async function proxy(request: NextRequest) {
  return refreshSession(request);
}

export const config = {
  // Session refresh is needed wherever a signed-in user is served. Static assets, brand files,
  // metadata images and health probes skip it.
  matcher: [
    "/((?!_next/static|_next/image|brand/|api/v1/health/|favicon.ico|icon.svg|apple-icon.png|opengraph-image|manifest.webmanifest).*)",
  ],
};
