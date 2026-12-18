// A tenant is one operator using Precap on its own sites. Today tenants are
// defined in code (`src/tenants/`); the admin app will move them to Postgres
// behind the same `TenantStore` interface, with organisations and users from
// the identity provider (Logto) owning them.
//
// Secrets never live in tenant config: it names the environment variable that
// holds each one, so a key can rotate without a code change.

import type { PrecapTour } from "@mrzen/precap";

/** The `--precap-*` tokens a tenant may set. Anything else is ignored. */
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
  /** The tenant's Tour Manager GraphQL endpoint, ending `/graphql`. */
  graphqlEndpoint: string;
  /** Name of the environment variable holding the Tour Manager API key. */
  apiKeyEnv: string;
};

/** Ready-made tours, for demos and tests. */
export type FixtureSource = {
  kind: "fixture";
  tours: Record<string, PrecapTour>;
};

export type TenantSource = TourManagerSource | FixtureSource;

export type LeadDestination =
  | { kind: "none" }
  /** POSTs the saved trip as JSON, signed with `X-Precap-Signature` when a secret is set. */
  | { kind: "webhook"; urlEnv: string; secretEnv?: string }
  /** A Basin form id: saved trips arrive as Basin submissions. */
  | { kind: "basin"; formId: string };

export type Tenant = {
  /** URL-safe id, used in the snippet and API paths. */
  id: string;
  /** The operator's name as visitors know it; the chat uses it. */
  name: string;
  /** Origins allowed to embed Precap (`https://www.example.com`). */
  origins: string[];
  source: TenantSource;
  /** The tour page's path on the tenant's site, with `{slug}`. */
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
    /** Questions across the tenant per calendar month; the chat falls back
     * to rules-based answers once it is spent. */
    monthlyBudget: number;
  };
  leads: LeadDestination;
  booking: {
    /** Element id on the tour page to scroll to for "See dates and book". */
    sectionId?: string;
  };
};

export interface TenantStore {
  get(id: string): Promise<Tenant | null>;
}
