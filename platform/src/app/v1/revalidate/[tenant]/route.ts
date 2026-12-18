import { timingSafeEqual } from "node:crypto";
import { jsonError } from "@/lib/cors";
import { isValidServerKey, snapshotSlugs } from "@/lib/sites";
import { getTenant } from "@/lib/tenants/store";
import { isTourSlug, loadTour } from "@/lib/tours";
// Main variables.
//
export const dynamic = "force-dynamic";
export const maxDuration = 60;
const MAX_TOURS = 25;
// Functions.
//
const bearer = function bearer(request: Request): string {
  return request.headers.get("authorization")?.replace(/^Bearer\s+/i, "").trim() ?? "";
};

/** The platform secret, for operators of the platform itself. */
const isPlatformSecret = function isPlatformSecret(given: string): boolean {
  const secret = process.env.PRECAP_REVALIDATE_SECRET?.trim();
  if (!secret || !given) {
    return false;
  }
  const a = Buffer.from(secret);
  const b = Buffer.from(given);
  return a.length === b.length && timingSafeEqual(a, b);
};

/**
 * Refreshes stored tour snapshots from the site's source, e.g. from a Tour
 * Manager webhook. `Authorization: Bearer <site server key>`; body
 * `{ "slug": "..." }` for one tour, or empty for every stored tour.
 */
export async function POST(request: Request, { params }: { params: Promise<{ tenant: string }> }) {
  const tenant = await getTenant((await params).tenant);
  if (!tenant || !tenant.organizationId) {
    return jsonError("Unknown site.", 404);
  }

  const key = bearer(request);
  if (!isPlatformSecret(key) && !(await isValidServerKey(tenant.id, key))) {
    return jsonError("Not allowed.", 401);
  }

  const body = (await request.json().catch(() => null)) as { slug?: unknown } | null;
  const slug = typeof body?.slug === "string" ? body.slug.trim().toLowerCase() : "";
  if (slug && !isTourSlug(slug)) {
    return jsonError("Invalid slug.", 400);
  }

  const slugs = slug ? [slug] : (await snapshotSlugs(tenant.id)).slice(0, MAX_TOURS);
  const results = [];
  for (const each of slugs) {
    const result = await loadTour(tenant, each, { force: true });
    results.push({ slug: each, ok: result.ok && !result.stale, ...(result.ok ? { ready: result.ready } : { error: result.error }) });
  }

  return Response.json({ ok: true, refreshed: results }, { headers: { "Cache-Control": "no-store" } });
}
