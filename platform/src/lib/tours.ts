import "server-only";

import { createHash } from "node:crypto";
import { and, desc, eq } from "drizzle-orm";
import { socialLinksFromUrls } from "@mrzen/precap";
import { TourManagerUnavailableError, buildPrecapTour, fetchTourManagerHoliday, isPrecapTourReady } from "@mrzen/precap/tour-manager";
import { getDb, hasDatabase, schema } from "@/db/client";
import { tourPath } from "./tenants/store";
// Types.
//
import type { PrecapTour } from "@mrzen/precap";
import type { Tenant } from "./tenants/types";
// Properties.
//
export type TourResult =
  | { ok: true; tour: PrecapTour; ready: boolean; fetchedAt: Date | null; stale: boolean }
  | { ok: false; status: 404 | 502 | 503; error: string };
// Main variables.
//
/** A snapshot is served without asking the source again for this long. The
 * revalidate webhook and the daily cron refresh it sooner. */
export const SNAPSHOT_FRESH_MS = 60 * 60 * 1000;
const SLUG = /^[a-z0-9][a-z0-9-]{0,150}$/i;
// One refresh per tour at a time on this instance.
const inFlight = new Map<string, Promise<TourResult>>();
// Functions.
//
export const isTourSlug = function isTourSlug(value: string): boolean {
  return SLUG.test(value);
};

const tourManagerKey = function tourManagerKey(tenant: Tenant): string {
  if (tenant.source.kind !== "tour-manager") {
    return "";
  }
  return tenant.secrets.tourManagerApiKey?.trim() || (tenant.source.apiKeyEnv ? process.env[tenant.source.apiKeyEnv]?.trim() ?? "" : "");
};

const hashTour = function hashTour(tour: PrecapTour): string {
  return createHash("sha256").update(JSON.stringify(tour)).digest("hex").slice(0, 32);
};

const readSnapshot = async function readSnapshot(tenant: Tenant, slug: string) {
  if (!tenant.organizationId || !hasDatabase()) {
    return null;
  }

  try {
    const db = await getDb();
    const [row] = await db
      .select()
      .from(schema.tourSnapshots)
      .where(and(eq(schema.tourSnapshots.siteId, tenant.id), eq(schema.tourSnapshots.slug, slug)))
      .limit(1);
    return row ?? null;
  } catch (error) {
    console.error(`[precap] ${tenant.id}: snapshot read failed`, error);
    return null;
  }
};

const writeSnapshot = async function writeSnapshot(tenant: Tenant, slug: string, tour: PrecapTour, ready: boolean): Promise<Date> {
  const fetchedAt = new Date();
  const db = await getDb();
  const values = { siteId: tenant.id, slug, tour, ready, contentHash: hashTour(tour), fetchedAt, lastError: null };
  await db
    .insert(schema.tourSnapshots)
    .values(values)
    .onConflictDoUpdate({ target: [schema.tourSnapshots.siteId, schema.tourSnapshots.slug], set: values });
  return fetchedAt;
};

const noteSnapshotError = async function noteSnapshotError(tenant: Tenant, slug: string, error: string): Promise<void> {
  try {
    const db = await getDb();
    await db
      .update(schema.tourSnapshots)
      .set({ lastError: error.slice(0, 500) })
      .where(and(eq(schema.tourSnapshots.siteId, tenant.id), eq(schema.tourSnapshots.slug, slug)));
  } catch {
    // Best effort: the error is logged already.
  }
};

/** Builds the tour from the site's source now, and stores the snapshot. */
const fetchFromSource = async function fetchFromSource(tenant: Tenant, slug: string): Promise<TourResult> {
  const options = { path: tourPath(tenant, slug), contact: tenant.contact, social: socialLinksFromUrls(tenant.social) };

  if (tenant.source.kind === "fixture") {
    const tour = tenant.source.tours[slug];
    return tour
      ? { ok: true, tour: { ...tour, ...options }, ready: isPrecapTourReady(tour), fetchedAt: null, stale: false }
      : { ok: false, status: 404, error: "This tour is not available." };
  }

  const apiKey = tourManagerKey(tenant);
  if (tenant.source.kind !== "tour-manager" || !apiKey) {
    return { ok: false, status: 503, error: "Precap is not set up for this site yet." };
  }

  const holiday = await fetchTourManagerHoliday({
    connection: { graphqlEndpoint: tenant.source.graphqlEndpoint, apiKey },
    slug,
    init: { cache: "no-store" },
  });
  if (!holiday) {
    return { ok: false, status: 404, error: "This tour is not available." };
  }

  // Reviews come from each operator's own feed: a connector for later.
  const tour = buildPrecapTour(holiday, options);
  const ready = isPrecapTourReady(tour);
  const fetchedAt = tenant.organizationId && hasDatabase() ? await writeSnapshot(tenant, slug, tour, ready) : null;
  return { ok: true, tour, ready, fetchedAt, stale: false };
};

/**
 * A site's tour, always built server-side from the site's own source, never
 * from anything the browser sends. Served from the stored snapshot while it
 * is fresh; refreshed from the source after that; and when the source is
 * down, the last good snapshot is served rather than an error.
 */
export const loadTour = async function loadTour(tenant: Tenant, rawSlug: string, { force = false } = {}): Promise<TourResult> {
  const slug = rawSlug.toLowerCase();
  if (!isTourSlug(slug)) {
    return { ok: false, status: 404, error: "This tour is not available." };
  }

  const snapshot = await readSnapshot(tenant, slug);
  if (snapshot && !force && Date.now() - snapshot.fetchedAt.getTime() < SNAPSHOT_FRESH_MS) {
    return { ok: true, tour: snapshot.tour, ready: snapshot.ready, fetchedAt: snapshot.fetchedAt, stale: false };
  }

  const key = `${tenant.id}:${slug}`;
  const pending =
    inFlight.get(key) ??
    fetchFromSource(tenant, slug)
      .catch(async (error: unknown): Promise<TourResult> => {
        if (!(error instanceof TourManagerUnavailableError)) {
          throw error;
        }
        console.error(`[precap] ${tenant.id}: Tour Manager unavailable for ${slug}`, error.message);
        await noteSnapshotError(tenant, slug, error.message);
        return snapshot
          ? { ok: true, tour: snapshot.tour, ready: snapshot.ready, fetchedAt: snapshot.fetchedAt, stale: true }
          : { ok: false, status: 502, error: "This tour can't be loaded right now." };
      })
      .finally(() => inFlight.delete(key));
  inFlight.set(key, pending);
  return pending;
};

/** Stored snapshots for a site, newest first, without the tour bodies. */
export const listSnapshots = async function listSnapshots(siteId: string) {
  const db = await getDb();
  return db
    .select({
      slug: schema.tourSnapshots.slug,
      ready: schema.tourSnapshots.ready,
      fetchedAt: schema.tourSnapshots.fetchedAt,
      lastError: schema.tourSnapshots.lastError,
      contentHash: schema.tourSnapshots.contentHash,
    })
    .from(schema.tourSnapshots)
    .where(eq(schema.tourSnapshots.siteId, siteId))
    .orderBy(desc(schema.tourSnapshots.fetchedAt));
};
