import { TENANTS } from "@/tenants";
// Types.
//
import type { Tenant, TenantStore } from "./types";
// Main variables.
//
const TENANT_ID = /^[a-z0-9][a-z0-9-]{1,40}$/;

/** Tenants defined in code. Swap for a Postgres store with the admin app. */
const codeStore: TenantStore = {
  async get(id) {
    return TENANTS.find((tenant) => tenant.id === id) ?? null;
  },
};
// Functions.
//
export const isTenantId = function isTenantId(value: string): boolean {
  return TENANT_ID.test(value);
};

export const getTenant = async function getTenant(id: string): Promise<Tenant | null> {
  return isTenantId(id) ? codeStore.get(id) : null;
};

/** Normalises an origin or URL to `scheme://host[:port]`, or "" if invalid. */
export const toOrigin = function toOrigin(value: string | null | undefined): string {
  try {
    return value ? new URL(value).origin : "";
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
