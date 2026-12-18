import { isAllowedOrigin } from "./tenants/store";
// Types.
//
import type { Tenant } from "./tenants/types";
// Functions.
//
/** CORS headers for a tenant's own origins; none for anyone else. The embed
 * calls the API same-origin, so this is only for hosts calling it directly. */
export const corsHeaders = function corsHeaders(tenant: Tenant | null, request: Request): Record<string, string> {
  const origin = request.headers.get("origin");
  if (!tenant || !origin || !isAllowedOrigin(tenant, origin)) {
    return {};
  }

  return {
    "Access-Control-Allow-Origin": origin,
    "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type",
    "Access-Control-Expose-Headers": "X-Precap-Chat-Mode, X-Precap-Chat-Pass",
    "Access-Control-Max-Age": "600",
    Vary: "Origin",
  };
};

export const jsonError = function jsonError(error: string, status: number, headers: Record<string, string> = {}): Response {
  return Response.json({ error }, { status, headers: { "Cache-Control": "no-store", ...headers } });
};
