import { corsHeaders, jsonError } from "@/lib/cors";
import { guardRequest } from "@/lib/guard";
import { incrementWindow, monthKey } from "@/lib/kv";
import { deliverLead, readSavedTrip } from "@/lib/leads";
import { getTenant } from "@/lib/tenants/store";
// Main variables.
//
export const dynamic = "force-dynamic";
// Functions.
//
/** Sends a visitor's saved trip to the tenant's lead destination. Precap keeps
 * no copy: storing trips (and share links) comes with retention rules. */
export async function POST(request: Request, { params }: { params: Promise<{ tenant: string }> }) {
  const tenant = await getTenant((await params).tenant);
  const cors = corsHeaders(tenant, request);
  if (!tenant || tenant.leads.kind === "none") {
    return jsonError("Saving is not available here.", 404, cors);
  }

  const body = (await request.json().catch(() => null)) as { trip?: unknown; token?: unknown } | null;
  const trip = readSavedTrip(body?.trip);
  if (!trip) {
    return jsonError("Please enter a valid email address.", 400, cors);
  }

  const token = typeof body?.token === "string" ? body.token.slice(0, 4096) : null;
  const guard = await guardRequest({ request, tenant, scope: "save", subject: trip.tour_code, token, pass: null });
  if (!guard.ok) {
    return jsonError(guard.error, guard.status, cors);
  }

  if (!(await deliverLead(tenant, trip))) {
    return jsonError("That didn't save. Please try again.", 502, cors);
  }

  void incrementWindow(`precap:${tenant.id}:usage:${monthKey()}:save`, 400 * 24 * 60 * 60).catch(() => null);
  return Response.json({ ok: true }, { headers: { ...cors, "Cache-Control": "no-store" } });
}

export async function OPTIONS(request: Request, { params }: { params: Promise<{ tenant: string }> }) {
  const tenant = await getTenant((await params).tenant);
  return new Response(null, { status: 204, headers: corsHeaders(tenant, request) });
}
