import { timingSafeEqual } from "node:crypto";
import { revalidateTag } from "next/cache";
import { jsonError } from "@/lib/cors";
import { getTenant } from "@/lib/tenants/store";
import { isTourSlug, tourCacheTag } from "@/lib/tours";
// Main variables.
//
export const dynamic = "force-dynamic";
// Functions.
//
const isAuthorised = function isAuthorised(request: Request): boolean {
  const secret = process.env.PRECAP_REVALIDATE_SECRET?.trim();
  const given = request.headers.get("authorization")?.replace(/^Bearer\s+/i, "").trim() ?? "";
  if (!secret || !given) {
    return false;
  }

  const a = Buffer.from(secret);
  const b = Buffer.from(given);
  return a.length === b.length && timingSafeEqual(a, b);
};

/**
 * Drops cached tour data when a tour changes in the tenant's source, e.g.
 * from a Tour Manager webhook. Body `{ "slug": "..." }` for one tour, or
 * empty for all of the tenant's tours.
 */
export async function POST(request: Request, { params }: { params: Promise<{ tenant: string }> }) {
  if (!isAuthorised(request)) {
    return jsonError("Not allowed.", 401);
  }

  const tenant = await getTenant((await params).tenant);
  if (!tenant) {
    return jsonError("Unknown site.", 404);
  }

  const body = (await request.json().catch(() => null)) as { slug?: unknown } | null;
  const slug = typeof body?.slug === "string" ? body.slug.trim() : "";
  if (slug && !isTourSlug(slug)) {
    return jsonError("Invalid slug.", 400);
  }

  const tag = tourCacheTag(tenant.id, slug || undefined);
  revalidateTag(tag, { expire: 0 });
  return Response.json({ ok: true, revalidated: tag });
}
