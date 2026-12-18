// Postgres schema (Supabase in production, PGlite locally).
//
// Organisations and their members live in Logto; `organizations` mirrors
// each Logto organisation so sites can belong to one. Secrets (a site's Tour
// Manager key, webhook URL and secret) are stored encrypted, never in clear.

import { boolean, index, integer, jsonb, pgTable, primaryKey, text, timestamp } from "drizzle-orm/pg-core";
// Types.
//
import type { PrecapSnapshot, PrecapTour } from "@mrzen/precap";
import type { SiteSettings } from "@/lib/tenants/types";
import type { CatalogueEntry } from "@/lib/catalogueEntry";
// Tables.
//
export const organizations = pgTable("organizations", {
  /** The Logto organisation id. */
  id: text("id").primaryKey(),
  name: text("name").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const sites = pgTable(
  "sites",
  {
    /** Public site id, as in the snippet: `site_…`. */
    id: text("id").primaryKey(),
    organizationId: text("organization_id")
      .notNull()
      .references(() => organizations.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    settings: jsonb("settings").$type<SiteSettings>().notNull(),
    /** AES-GCM sealed JSON of the site's secrets. */
    secrets: text("secrets"),
    /** SHA-256 of the site's server key, for the revalidate webhook. */
    serverKeyHash: text("server_key_hash"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index("sites_organization_idx").on(table.organizationId)],
);

/** The last good view model per tour: served while fresh, and while the
 * source is down. */
export const tourSnapshots = pgTable(
  "tour_snapshots",
  {
    siteId: text("site_id")
      .notNull()
      .references(() => sites.id, { onDelete: "cascade" }),
    slug: text("slug").notNull(),
    tour: jsonb("tour").$type<PrecapTour>().notNull(),
    ready: boolean("ready").notNull(),
    contentHash: text("content_hash").notNull(),
    fetchedAt: timestamp("fetched_at", { withTimezone: true }).notNull(),
    /** The last refresh error, cleared on success. */
    lastError: text("last_error"),
  },
  (table) => [primaryKey({ columns: [table.siteId, table.slug] })],
);

/** The site's tour list, as last read from its catalogue source. */
export const siteCatalogues = pgTable("site_catalogues", {
  siteId: text("site_id")
    .primaryKey()
    .references(() => sites.id, { onDelete: "cascade" }),
  entries: jsonb("entries").$type<CatalogueEntry[]>().notNull(),
  fetchedAt: timestamp("fetched_at", { withTimezone: true }).notNull(),
  lastError: text("last_error"),
});

/** Daily counters per site: opens, questions, saves, model answers. */
export const usageDaily = pgTable(
  "usage_daily",
  {
    siteId: text("site_id").notNull(),
    day: text("day").notNull(),
    metric: text("metric").notNull(),
    count: integer("count").notNull().default(0),
  },
  (table) => [primaryKey({ columns: [table.siteId, table.day, table.metric] })],
);

/** A visitor's trip, frozen when they shared it: the choices and a copy of the
 * tour as it was, so the link plays what they saw even after prices change.
 * Holds no email address or other contact detail. Expires 180 days after it
 * was last opened. No foreign key on `site_id`: code-defined sites (the demo)
 * have no row in `sites`. */
export const sharedTrips = pgTable(
  "shared_trips",
  {
    /** The unguessable id in the share URL. */
    id: text("id").primaryKey(),
    siteId: text("site_id").notNull(),
    slug: text("slug").notNull(),
    tour: jsonb("tour").$type<PrecapTour>().notNull(),
    snapshot: jsonb("snapshot").$type<PrecapSnapshot>().notNull(),
    /** The sharer's first name, for the page title and the pictures. */
    name: text("name").notNull().default(""),
    views: integer("views").notNull().default(0),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
  },
  (table) => [index("shared_trips_expires_idx").on(table.expiresAt), index("shared_trips_site_idx").on(table.siteId)],
);
