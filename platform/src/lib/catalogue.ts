import "server-only";

import { eq } from "drizzle-orm";
import { getDb, schema } from "@/db/client";
import { toCatalogueEntry } from "./catalogueEntry.ts";
import { fetchSiteJson } from "./siteFetch";
// Types.
//
import type { CatalogueEntry } from "./catalogueEntry.ts";
import type { Tenant } from "./tenants/types";

export type { CatalogueEntry } from "./catalogueEntry.ts";
// Properties.
//
export type Catalogue = { entries: CatalogueEntry[]; fetchedAt: Date | null; lastError: string | null };
// Main variables.
//
export const CATALOGUE_FRESH_MS = 6 * 60 * 60 * 1000;
const MAX_ENTRIES = 2000;
// Functions.
//
const fetchEntries = async function fetchEntries(tenant: Tenant): Promise<CatalogueEntry[]> {
  const source = tenant.catalogue ?? { kind: "none" };
  let records: unknown[] = [];

  if (source.kind === "feed") {
    const json = await fetchSiteJson<unknown>(tenant, source.url, 30_000);
    records = Array.isArray(json) ? json : Array.isArray((json as { holidays?: unknown[] })?.holidays) ? (json as { holidays: unknown[] }).holidays : [];
  } else if (source.kind === "algolia") {
    const key = tenant.secrets.algoliaSearchKey?.trim();
    if (!key) {
      throw new Error("Add the Algolia search-only key.");
    }
    const res = await fetch(
      `https://${encodeURIComponent(source.appId)}-dsn.algolia.net/1/indexes/${encodeURIComponent(source.indexName)}/query`,
      {
        method: "POST",
        headers: { "X-Algolia-Application-Id": source.appId, "X-Algolia-API-Key": key, "Content-Type": "application/json" },
        body: JSON.stringify({ query: "", hitsPerPage: 1000, attributesToHighlight: [] }),
        signal: AbortSignal.timeout(20_000),
        cache: "no-store",
      },
    );
    if (!res.ok) {
      throw new Error(`Algolia responded with HTTP ${res.status}.`);
    }
    records = ((await res.json()) as { hits?: unknown[] }).hits ?? [];
  } else {
    return [];
  }

  const seen = new Set<string>();
  return records
    .map(toCatalogueEntry)
    .filter((entry): entry is CatalogueEntry => Boolean(entry) && !seen.has(entry!.slug) && Boolean(seen.add(entry!.slug)))
    .slice(0, MAX_ENTRIES);
};

/** The site's tour list from the database, refreshed from its source when
 * older than six hours (or when asked). A failed refresh keeps the old list. */
export const getCatalogue = async function getCatalogue(tenant: Tenant, { refresh = false } = {}): Promise<Catalogue> {
  if (!tenant.organizationId) {
    return { entries: [], fetchedAt: null, lastError: null };
  }

  const db = await getDb();
  const [stored] = await db.select().from(schema.siteCatalogues).where(eq(schema.siteCatalogues.siteId, tenant.id)).limit(1);
  const fresh = stored && Date.now() - stored.fetchedAt.getTime() < CATALOGUE_FRESH_MS;
  if ((fresh && !refresh) || (tenant.catalogue?.kind ?? "none") === "none") {
    return stored ? { entries: stored.entries, fetchedAt: stored.fetchedAt, lastError: stored.lastError } : { entries: [], fetchedAt: null, lastError: null };
  }

  try {
    const entries = await fetchEntries(tenant);
    const fetchedAt = new Date();
    await db
      .insert(schema.siteCatalogues)
      .values({ siteId: tenant.id, entries, fetchedAt, lastError: null })
      .onConflictDoUpdate({ target: schema.siteCatalogues.siteId, set: { entries, fetchedAt, lastError: null } });
    return { entries, fetchedAt, lastError: null };
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    console.error(`[precap] ${tenant.id}: catalogue refresh failed`, message);
    if (stored) {
      await db.update(schema.siteCatalogues).set({ lastError: message.slice(0, 300) }).where(eq(schema.siteCatalogues.siteId, tenant.id));
      return { entries: stored.entries, fetchedAt: stored.fetchedAt, lastError: message };
    }
    return { entries: [], fetchedAt: null, lastError: message };
  }
};
