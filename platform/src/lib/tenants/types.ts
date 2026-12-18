// A site is one website using Precap; each belongs to an organisation (a
// Logto organisation). The API and snippet call it the "site" (`data-site`);
// in code a resolved, ready-to-use site is a `Tenant`.
//
// Sites come from Postgres (made in the admin app) or from code
// (`src/tenants/`: the demo). Secrets are kept apart: encrypted in the
// database, or named environment variables for code-defined sites.

import type { PrecapTour } from "@mrzen/precap";

/** The `--precap-*` tokens a site may set. Anything else is ignored. */
export const THEME_TOKENS = [
  "ink",
  "ink-raised",
  "ink-light",
  "accent",
  "added",
  "love",
  "error",
  "paper",
  "stamp",
  "stamp-line",
  "white",
  "display",
  "body",
  "launcher-radius",
] as const;

export type ThemeToken = (typeof THEME_TOKENS)[number];

export type TourManagerSource = {
  kind: "tour-manager";
  /** The Tour Manager GraphQL endpoint, ending `/graphql`. */
  graphqlEndpoint: string;
  /** Code-defined sites only: the environment variable holding the key.
   * Sites made in the admin app keep their key in `secrets`. */
  apiKeyEnv?: string;
};

/** Ready-made tours, for the demo and tests. Code-defined sites only. */
export type FixtureSource = {
  kind: "fixture";
  tours: Record<string, PrecapTour>;
};

/** A site that has not been connected to a data source yet. */
export type NoSource = { kind: "none" };

export type TenantSource = TourManagerSource | FixtureSource | NoSource;

export type LeadDestination =
  | { kind: "none" }
  /** POSTs the saved trip as JSON, signed with `X-Precap-Signature` when a
   * secret is set. The URL and secret are secrets (or env names in code). */
  | { kind: "webhook"; urlEnv?: string; secretEnv?: string }
  /** A Basin form id: saved trips arrive as Basin submissions. */
  | { kind: "basin"; formId: string };

/** Where the site's list of tours comes from: card-level data for the admin's
 * tour list and snapshot building, never for the story itself. */
export type CatalogueSource =
  | { kind: "none" }
  /** A JSON array of tour records, e.g. the feed a site gives Algolia. */
  | { kind: "feed"; url: string }
  /** An Algolia index, queried with a search-only key (kept in secrets). */
  | { kind: "algolia"; appId: string; indexName: string };

/** Everything about a site that is not secret: stored as JSON per site. */
export type SiteSettings = {
  /** Origins allowed to embed Precap (`https://www.example.com`). */
  origins: string[];
  source: TourManagerSource | NoSource;
  /** The site's tour list. Optional; older sites have none. */
  catalogue?: CatalogueSource;
  /** A JSON URL with `{slug}` returning the tour's reviews; must be on one of
   * the site's origins. Optional. */
  reviewsUrl?: string;
  /** The tour page's path on the site, with `{slug}`. */
  pathTemplate: string;
  contact: PrecapTour["contact"];
  /** Social profile URLs, shown on the finish slide. */
  social: string[];
  theme: {
    tokens: Partial<Record<ThemeToken, string>>;
    /** A Google Fonts stylesheet URL for `display` and `body`, if they need one. */
    fontsUrl?: string;
  };
  labels: { title?: string; subtitle?: string; tip?: string };
  chat: {
    enabled: boolean;
    /** Overrides the package default model. */
    model?: string;
    /** Questions per visitor per day. */
    dailyPerVisitor: number;
    /** Model answers across the site per calendar month; the chat falls back
     * to rules-based answers once it is spent. */
    monthlyBudget: number;
  };
  leads: LeadDestination;
  booking: {
    /** Element id on the tour page to scroll to for "See dates and book". */
    sectionId?: string;
  };
};

/** Secret values, decrypted only in memory on the server. */
export type SiteSecrets = {
  tourManagerApiKey?: string;
  algoliaSearchKey?: string;
  webhookUrl?: string;
  webhookSecret?: string;
};

export type Tenant = Omit<SiteSettings, "source"> & {
  /** Public site id, used in the snippet and API paths. */
  id: string;
  /** The operator's name as visitors know it; the chat uses it. */
  name: string;
  /** The owning organisation; null for code-defined sites. */
  organizationId: string | null;
  source: TenantSource;
  secrets: SiteSecrets;
};

export interface TenantStore {
  get(id: string): Promise<Tenant | null>;
}
