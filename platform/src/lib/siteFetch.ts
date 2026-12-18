import "server-only";

import { isAllowedOrigin } from "./tenants/store";
// Types.
//
import type { Tenant } from "./tenants/types";
// Main variables.
//
const MAX_BYTES = 8 * 1024 * 1024;
// Functions.
//
/** True when the URL is on one of the site's own allowed origins. The server
 * only fetches from there, so site settings can't point it anywhere else. */
export const isSiteUrl = function isSiteUrl(tenant: Tenant, url: string): boolean {
  try {
    const parsed = new URL(url);
    const secure = parsed.protocol === "https:" || (parsed.protocol === "http:" && ["localhost", "127.0.0.1"].includes(parsed.hostname));
    return secure && isAllowedOrigin(tenant, parsed.origin);
  } catch {
    return false;
  }
};

/** GETs JSON from the site, with a timeout and a size cap. */
export const fetchSiteJson = async function fetchSiteJson<T>(tenant: Tenant, url: string, timeoutMs = 15_000): Promise<T> {
  if (!isSiteUrl(tenant, url)) {
    throw new Error("The URL must be on one of the site's allowed origins.");
  }

  const res = await fetch(url, {
    headers: { Accept: "application/json", "User-Agent": "Precap/1 (+tour data fetch)" },
    signal: AbortSignal.timeout(timeoutMs),
    cache: "no-store",
    redirect: "error",
  });
  if (!res.ok) {
    throw new Error(`HTTP ${res.status}`);
  }

  const length = Number(res.headers.get("content-length") ?? 0);
  if (length > MAX_BYTES) {
    throw new Error("The response is too large.");
  }
  const text = await res.text();
  if (text.length > MAX_BYTES) {
    throw new Error("The response is too large.");
  }
  return JSON.parse(text) as T;
};
