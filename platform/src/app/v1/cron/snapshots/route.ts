import { timingSafeEqual } from "node:crypto";
import { lt } from "drizzle-orm";
import { getDb, schema } from "@/db/client";
import { jsonError } from "@/lib/cors";
import { deleteExpiredShares } from "@/lib/shares";
import { getTenant } from "@/lib/tenants/store";
import { loadTour } from "@/lib/tours";
// Main variables.
//
export const dynamic = "force-dynamic";
export const maxDuration = 300;
const STALE_AFTER_MS = 12 * 60 * 60 * 1000;
const MAX_PER_RUN = 60;
// Functions.
//
/** Daily (vercel.json): refreshes the oldest snapshots, so prices and dates
 * stay current even for tours nobody has opened lately, and deletes expired
 * shared trips. Vercel sends
 * `Authorization: Bearer $CRON_SECRET`. */
export async function GET(request: Request) {
  const secret = process.env.CRON_SECRET?.trim();
  const given = request.headers.get("authorization")?.replace(/^Bearer\s+/i, "").trim() ?? "";
  if (!secret || Buffer.from(secret).length !== Buffer.from(given).length || !timingSafeEqual(Buffer.from(secret), Buffer.from(given))) {
    return jsonError("Not allowed.", 401);
  }

  const db = await getDb();
  const stale = await db
    .select({ siteId: schema.tourSnapshots.siteId, slug: schema.tourSnapshots.slug })
    .from(schema.tourSnapshots)
    .where(lt(schema.tourSnapshots.fetchedAt, new Date(Date.now() - STALE_AFTER_MS)))
    .orderBy(schema.tourSnapshots.fetchedAt)
    .limit(MAX_PER_RUN);

  let refreshed = 0;
  for (const { siteId, slug } of stale) {
    const tenant = await getTenant(siteId);
    const result = tenant ? await loadTour(tenant, slug, { force: true }) : null;
    if (result?.ok && !result.stale) {
      refreshed += 1;
    }
  }

  // Shared trips nobody has opened for 180 days go too.
  const expired = await deleteExpiredShares().catch((error: unknown) => {
    console.error("[precap] Expired shares not removed", error);
    return 0;
  });

  return Response.json({ ok: true, checked: stale.length, refreshed, expiredShares: expired });
}
