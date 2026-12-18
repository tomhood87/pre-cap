import { corsHeaders, jsonError } from "@/lib/cors";
import { getTenant } from "@/lib/tenants/store";
import { loadTour } from "@/lib/tours";

/** The tour's view model: what the explorer renders, built server-side from
 * the tenant's own data source. */
export async function GET(request: Request, { params }: { params: Promise<{ tenant: string; tour: string }> }) {
  const { tenant: tenantId, tour: slug } = await params;
  const tenant = await getTenant(tenantId);
  const cors = corsHeaders(tenant, request);
  if (!tenant) {
    return jsonError("Unknown site.", 404, cors);
  }

  const result = await loadTour(tenant, slug);
  if (!result.ok) {
    return jsonError(result.error, result.status, cors);
  }

  return Response.json(
    { ready: result.ready, tour: result.tour },
    { headers: { ...cors, "Cache-Control": "public, s-maxage=300, stale-while-revalidate=3600", Vary: "Origin" } },
  );
}

export async function OPTIONS(request: Request, { params }: { params: Promise<{ tenant: string }> }) {
  const tenant = await getTenant((await params).tenant);
  return new Response(null, { status: 204, headers: corsHeaders(tenant, request) });
}
