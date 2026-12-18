import { eq } from "drizzle-orm";
import { getDb, hasDatabase, schema } from "@/db/client";
import { unseal } from "@/lib/crypto";
import { TENANTS } from "@/tenants";
// Types.
//
import type { SiteSecrets, SiteSettings, Tenant } from "./types";
// Main variables.
//
const TENANT_ID = /^[a-z0-9][a-z0-9_-]{1,40}$/;
// Sites change rarely and are read on every launcher, chat and embed request.
const CACHE_MS = 30_000;
const cache = new Map<string, { tenant: Tenant | null; at: number }>();
// Functions.
//
export const isTenantId = function isTenantId(value: string): boolean {
  return TENANT_ID.test(value);
};

export const siteToTenant = function siteToTenant(row: {
  id: string;
  name: string;
  organizationId: string;
  settings: SiteSettings;
  secrets: string | null;
}): Tenant {
  return {
    ...row.settings,
    id: row.id,
    name: row.name,
    organizationId: row.organizationId,
    secrets: unseal<SiteSecrets>(row.secrets) ?? {},
  };
};

/** A site by public id: code-defined first (the demo), then the database. */
export const getTenant = async function getTenant(id: string): Promise<Tenant | null> {
  if (!isTenantId(id)) {
    return null;
  }

  const coded = TENANTS.find((tenant) => tenant.id === id);
  if (coded) {
    return coded;
  }

  const cached = cache.get(id);
  if (cached && Date.now() - cached.at < CACHE_MS) {
    return cached.tenant;
  }

  if (!hasDatabase()) {
    return null;
  }

  try {
    const db = await getDb();
    const [row] = await db.select().from(schema.sites).where(eq(schema.sites.id, id)).limit(1);
    const tenant = row ? siteToTenant(row) : null;
    cache.set(id, { tenant, at: Date.now() });
    return tenant;
  } catch (error) {
    console.error(`[precap] Site lookup failed for ${id}`, error);
    // Keep serving a known site through a database blip.
    return cached?.tenant ?? null;
  }
};

/** Drops a site from this instance's cache after it changes. */
export const forgetTenant = function forgetTenant(id: string): void {
  cache.delete(id);
};

/** Normalises an origin or URL to `scheme://host[:port]`, or "" if invalid. */
export const toOrigin = function toOrigin(value: string | null | undefined): string {
  try {
    const url = value ? new URL(value) : null;
    return url && /^https?:$/.test(url.protocol) ? url.origin : "";
  } catch {
    return "";
  }
};

export const isAllowedOrigin = function isAllowedOrigin(tenant: Tenant, origin: string | null | undefined): boolean {
  const wanted = toOrigin(origin);
  return Boolean(wanted) && tenant.origins.some((allowed) => toOrigin(allowed) === wanted);
};

export const tourPath = function tourPath(tenant: Tenant, slug: string): string {
  return tenant.pathTemplate.replace("{slug}", encodeURIComponent(slug));
};
