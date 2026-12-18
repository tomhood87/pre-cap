import { corsHeaders, jsonError } from "@/lib/cors";
import { guardRequest } from "@/lib/guard";
import { createShare, sharingAvailable } from "@/lib/shares";
import { getTenant } from "@/lib/tenants/store";
import { isTourSlug } from "@/lib/tours";
import { meter } from "@/lib/usage";
// Main variables.
//
export const dynamic = "force-dynamic";
const MAX_BODY = 20_000;
// Functions.
//
const readBody = async function readBody(request: Request): Promise<{ slug?: unknown; snapshot?: unknown; token?: unknown } | null> {
  const raw = await request.text();
  if (raw.length > MAX_BODY) {
    return null;
  }

  try {
    return JSON.parse(raw) as { slug?: unknown; snapshot?: unknown; token?: unknown };
  } catch {
    return null;
  }
};

/** Freezes a visitor's trip behind a hosted link. The tour is rebuilt here from
 * the site's own data; only the visitor's choices come from the browser, and
 * those are reconciled against it. Nothing personal (email, phone) is stored. */
export async function POST(request: Request, { params }: { params: Promise<{ tenant: string }> }) {
  const tenant = await getTenant((await params).tenant);
  const cors = corsHeaders(tenant, request);
  if (!tenant || !sharingAvailable()) {
    return jsonError("Sharing is not available here.", 404, cors);
  }

  const body = await readBody(request);
  const slug = typeof body?.slug === "string" ? body.slug.toLowerCase() : "";
  if (!isTourSlug(slug)) {
    return jsonError("This tour can't be shared.", 400, cors);
  }

  const token = typeof body?.token === "string" ? body.token.slice(0, 4096) : null;
  const guard = await guardRequest({ request, tenant, scope: "share", subject: slug, token, pass: null });
  if (!guard.ok) {
    return jsonError(guard.error, guard.status, cors);
  }

  const links = await createShare(tenant, slug, body?.snapshot).catch((error: unknown) => {
    console.error(`[precap] ${tenant.id}: share not stored`, error);
    return null;
  });
  if (!links) {
    return jsonError("We couldn't make that link. Please try again.", 502, cors);
  }

  void meter(tenant, "share");
  return Response.json({ ...links, pass: guard.pass }, { headers: { ...cors, "Cache-Control": "no-store" } });
}

export async function OPTIONS(request: Request, { params }: { params: Promise<{ tenant: string }> }) {
  const tenant = await getTenant((await params).tenant);
  return new Response(null, { status: 204, headers: corsHeaders(tenant, request) });
}
