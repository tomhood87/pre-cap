import "server-only";

import { and, eq, lt, sql } from "drizzle-orm";
import { reconcileSnapshot } from "@mrzen/precap";
import { getDb, hasDatabase, schema } from "@/db/client";
import { appUrl } from "./appUrl";
import { isShareId, newShareId } from "./shareIds";
import { loadTour } from "./tours";
export { isShareFormat, isShareId, newShareId, SHARE_FORMATS } from "./shareIds";
export type { ShareImageFormat } from "./shareIds";
// Types.
//
import type { PrecapShareFormat, PrecapSnapshot, PrecapTour } from "@mrzen/precap";
import type { Tenant } from "./tenants/types";
// Properties.
//
export type SharedTrip = {
  id: string;
  siteId: string;
  slug: string;
  tour: PrecapTour;
  snapshot: PrecapSnapshot;
  name: string;
  createdAt: Date;
};

export type ShareLinks = {
  id: string;
  url: string;
  reel: string;
  images: Record<PrecapShareFormat, string>;
};
// Main variables.
//
/** A share is kept for this long after it was last opened. */
export const SHARE_TTL_MS = 180 * 24 * 60 * 60 * 1000;
/** The public URLs for a stored share: its page and one picture per format. */
export const shareLinks = function shareLinks(id: string): ShareLinks {
  const url = `${appUrl()}/t/${id}`;
  return {
    id,
    url,
    reel: `${url}/reel`,
    images: { story: `${url}/image/story`, post: `${url}/image/post`, pin: `${url}/image/pin` },
  };
};

export const sharingAvailable = function sharingAvailable(): boolean {
  return hasDatabase();
};

/**
 * Freezes a visitor's trip: the tour is loaded here on the server (never
 * taken from the browser) and the choices are reconciled against it, then both
 * are stored under a new unguessable id. Null when the tour can't be shown.
 */
export const createShare = async function createShare(tenant: Tenant, slug: string, rawSnapshot: unknown): Promise<ShareLinks | null> {
  const result = await loadTour(tenant, slug);
  if (!result.ok || !result.ready) {
    return null;
  }

  const snapshot = reconcileSnapshot(result.tour, rawSnapshot);
  const db = await getDb();
  const id = newShareId();
  await db.insert(schema.sharedTrips).values({
    id,
    siteId: tenant.id,
    slug: slug.toLowerCase(),
    tour: result.tour,
    snapshot,
    name: snapshot.answers.name.slice(0, 24),
    expiresAt: new Date(Date.now() + SHARE_TTL_MS),
  });
  return shareLinks(id);
};

/** A live share by id, or null if unknown or expired. `touch` counts a view
 * and keeps the share alive another 180 days. */
export const getShare = async function getShare(id: string, { touch = false } = {}): Promise<SharedTrip | null> {
  if (!isShareId(id) || !hasDatabase()) {
    return null;
  }

  try {
    const db = await getDb();
    const [row] = await db.select().from(schema.sharedTrips).where(eq(schema.sharedTrips.id, id)).limit(1);
    if (!row || row.expiresAt.getTime() < Date.now()) {
      return null;
    }

    if (touch) {
      void db
        .update(schema.sharedTrips)
        .set({ views: sql`${schema.sharedTrips.views} + 1`, expiresAt: new Date(Date.now() + SHARE_TTL_MS) })
        .where(eq(schema.sharedTrips.id, id))
        .catch((error: unknown) => console.error("[precap] share view not recorded", error));
    }

    return {
      id: row.id,
      siteId: row.siteId,
      slug: row.slug,
      tour: row.tour,
      snapshot: reconcileSnapshot(row.tour, row.snapshot),
      name: row.name,
      createdAt: row.createdAt,
    };
  } catch (error) {
    console.error(`[precap] share ${id} lookup failed`, error);
    return null;
  }
};

/** Removes shares nobody has opened for 180 days. Returns how many. */
export const deleteExpiredShares = async function deleteExpiredShares(): Promise<number> {
  const db = await getDb();
  const gone = await db
    .delete(schema.sharedTrips)
    .where(and(lt(schema.sharedTrips.expiresAt, new Date())))
    .returning({ id: schema.sharedTrips.id });
  return gone.length;
};
