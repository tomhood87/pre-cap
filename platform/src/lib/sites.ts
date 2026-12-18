import "server-only";

import { timingSafeEqual } from "node:crypto";
import { and, asc, eq } from "drizzle-orm";
import { getDb, schema } from "@/db/client";
import { randomId, randomKey, seal, sha256, unseal } from "./crypto";
import { forgetTenant, siteToTenant } from "./tenants/store";
// Types.
//
import type { SiteSecrets, SiteSettings, Tenant } from "./tenants/types";
// Main variables.
//
export const DEFAULT_SITE_SETTINGS: SiteSettings = {
  origins: [],
  source: { kind: "none" },
  pathTemplate: "/holidays/{slug}",
  contact: { phone: "", email: "" },
  social: [],
  theme: { tokens: {} },
  labels: {},
  chat: { enabled: true, dailyPerVisitor: 60, monthlyBudget: 1000 },
  leads: { kind: "none" },
  booking: {},
};
// Functions.
//
export const ensureOrganization = async function ensureOrganization(id: string, name: string): Promise<void> {
  const db = await getDb();
  await db
    .insert(schema.organizations)
    .values({ id, name })
    .onConflictDoUpdate({ target: schema.organizations.id, set: { name } });
};

export const listSites = async function listSites(organizationId: string) {
  const db = await getDb();
  return db
    .select({ id: schema.sites.id, name: schema.sites.name, settings: schema.sites.settings, updatedAt: schema.sites.updatedAt })
    .from(schema.sites)
    .where(eq(schema.sites.organizationId, organizationId))
    .orderBy(asc(schema.sites.name));
};

/** A site, only if it belongs to the organisation: every admin read and
 * write goes through this, so one organisation can't reach another's. */
export const getOrganizationSite = async function getOrganizationSite(organizationId: string, siteId: string): Promise<Tenant | null> {
  const db = await getDb();
  const [row] = await db
    .select()
    .from(schema.sites)
    .where(and(eq(schema.sites.id, siteId), eq(schema.sites.organizationId, organizationId)))
    .limit(1);
  return row ? siteToTenant(row) : null;
};

export const createSite = async function createSite(organizationId: string, name: string): Promise<string> {
  const db = await getDb();
  const id = randomId("site");
  await db.insert(schema.sites).values({ id, organizationId, name, settings: DEFAULT_SITE_SETTINGS });
  return id;
};

/**
 * Saves settings and merges secrets: a secret left out keeps its value, an
 * empty string clears it. Secrets are never sent back to the browser.
 */
/** The form was loaded before someone else saved the site. */
export class StaleSiteError extends Error {}

export const siteVersion = async function siteVersion(siteId: string): Promise<string> {
  const db = await getDb();
  const [row] = await db.select({ updatedAt: schema.sites.updatedAt }).from(schema.sites).where(eq(schema.sites.id, siteId)).limit(1);
  return row?.updatedAt.toISOString() ?? "";
};

export const updateSite = async function updateSite(
  organizationId: string,
  siteId: string,
  {
    name,
    settings,
    secrets,
    version,
  }: { name: string; settings: SiteSettings; secrets: Partial<Record<keyof SiteSecrets, string>>; version?: string },
): Promise<void> {
  const db = await getDb();
  const [row] = await db
    .select({ secrets: schema.sites.secrets, updatedAt: schema.sites.updatedAt })
    .from(schema.sites)
    .where(and(eq(schema.sites.id, siteId), eq(schema.sites.organizationId, organizationId)))
    .limit(1);
  if (!row) {
    throw new Error("Site not found");
  }
  // A save from a page loaded before the last save would put back old values.
  if (version && row.updatedAt.toISOString() !== version) {
    throw new StaleSiteError("Site changed since the form was loaded");
  }

  const merged: SiteSecrets = { ...(unseal<SiteSecrets>(row.secrets) ?? {}) };
  for (const [key, value] of Object.entries(secrets) as Array<[keyof SiteSecrets, string | undefined]>) {
    if (value === undefined) {
      continue;
    }
    if (value.trim()) {
      merged[key] = value.trim();
    } else {
      delete merged[key];
    }
  }

  await db
    .update(schema.sites)
    .set({ name, settings, secrets: Object.keys(merged).length ? seal(merged) : null, updatedAt: new Date() })
    .where(and(eq(schema.sites.id, siteId), eq(schema.sites.organizationId, organizationId)));
  forgetTenant(siteId);
};

export const deleteSite = async function deleteSite(organizationId: string, siteId: string): Promise<void> {
  const db = await getDb();
  await db.delete(schema.sites).where(and(eq(schema.sites.id, siteId), eq(schema.sites.organizationId, organizationId)));
  forgetTenant(siteId);
};

/** A new server key for the site's webhooks. Shown once; only its hash is kept. */
export const rotateServerKey = async function rotateServerKey(organizationId: string, siteId: string): Promise<string> {
  const key = randomKey("psk");
  const db = await getDb();
  await db
    .update(schema.sites)
    .set({ serverKeyHash: sha256(key), updatedAt: new Date() })
    .where(and(eq(schema.sites.id, siteId), eq(schema.sites.organizationId, organizationId)));
  return key;
};

export const hasServerKey = async function hasServerKey(siteId: string): Promise<boolean> {
  const db = await getDb();
  const [row] = await db.select({ hash: schema.sites.serverKeyHash }).from(schema.sites).where(eq(schema.sites.id, siteId)).limit(1);
  return Boolean(row?.hash);
};

export const isValidServerKey = async function isValidServerKey(siteId: string, key: string): Promise<boolean> {
  if (!key.startsWith("psk_")) {
    return false;
  }

  const db = await getDb();
  const [row] = await db.select({ hash: schema.sites.serverKeyHash }).from(schema.sites).where(eq(schema.sites.id, siteId)).limit(1);
  if (!row?.hash) {
    return false;
  }

  const expected = Buffer.from(row.hash);
  const given = Buffer.from(sha256(key));
  return expected.length === given.length && timingSafeEqual(expected, given);
};

export const snapshotSlugs = async function snapshotSlugs(siteId: string): Promise<string[]> {
  const db = await getDb();
  const rows = await db.select({ slug: schema.tourSnapshots.slug }).from(schema.tourSnapshots).where(eq(schema.tourSnapshots.siteId, siteId));
  return rows.map((row) => row.slug);
};
