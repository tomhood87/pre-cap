import "server-only";

import { socialLinksFromUrls } from "@mrzen/precap";
import { TourManagerUnavailableError, buildPrecapTour, fetchTourManagerHoliday, isPrecapTourReady } from "@mrzen/precap/tour-manager";
import { tourPath } from "./tenants/store";
// Types.
//
import type { PrecapTour } from "@mrzen/precap";
import type { Tenant } from "./tenants/types";
// Properties.
//
export type TourResult =
  | { ok: true; tour: PrecapTour; ready: boolean }
  | { ok: false; status: 404 | 502 | 503; error: string };
// Main variables.
//
/** Tour Manager responses are cached this long; the revalidate webhook
 * clears them sooner when a tour changes. */
export const TOUR_REVALIDATE_SECONDS = 60 * 60;
const SLUG = /^[a-z0-9][a-z0-9-]{0,150}$/i;
// Functions.
//
export const tourCacheTag = function tourCacheTag(tenantId: string, slug?: string): string {
  return slug ? `precap-tour:${tenantId}:${slug.toLowerCase()}` : `precap-tour:${tenantId}`;
};

export const isTourSlug = function isTourSlug(value: string): boolean {
  return SLUG.test(value);
};

/**
 * Builds a tenant's tour from its data source. Always server-side, from the
 * tenant's own source: never from anything the browser sends.
 */
export const loadTour = async function loadTour(tenant: Tenant, slug: string): Promise<TourResult> {
  if (!isTourSlug(slug)) {
    return { ok: false, status: 404, error: "This tour is not available." };
  }

  const options = {
    path: tourPath(tenant, slug),
    contact: tenant.contact,
    social: socialLinksFromUrls(tenant.social),
  };

  if (tenant.source.kind === "fixture") {
    const tour = tenant.source.tours[slug.toLowerCase()];
    return tour
      ? { ok: true, tour: { ...tour, ...options }, ready: isPrecapTourReady(tour) }
      : { ok: false, status: 404, error: "This tour is not available." };
  }

  const apiKey = process.env[tenant.source.apiKeyEnv]?.trim();
  if (!apiKey) {
    console.error(`[precap] ${tenant.id}: ${tenant.source.apiKeyEnv} is not set.`);
    return { ok: false, status: 503, error: "Precap is not set up for this site yet." };
  }

  try {
    const holiday = await fetchTourManagerHoliday({
      connection: { graphqlEndpoint: tenant.source.graphqlEndpoint, apiKey },
      slug,
      init: {
        cache: "force-cache",
        next: { revalidate: TOUR_REVALIDATE_SECONDS, tags: [tourCacheTag(tenant.id), tourCacheTag(tenant.id, slug)] },
      },
    });
    if (!holiday) {
      return { ok: false, status: 404, error: "This tour is not available." };
    }

    // Reviews come from each tenant's own feed: a connector for later.
    const tour = buildPrecapTour(holiday, options);
    return { ok: true, tour, ready: isPrecapTourReady(tour) };
  } catch (error) {
    if (error instanceof TourManagerUnavailableError) {
      console.error(`[precap] ${tenant.id}: Tour Manager unavailable for ${slug}`, error.message);
      return { ok: false, status: 502, error: "This tour can't be loaded right now." };
    }
    throw error;
  }
};
