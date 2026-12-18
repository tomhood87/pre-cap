// Tour Manager client: fetches one holiday with everything `buildPrecapTour`
// reads, from a tenant's own GraphQL endpoint and API key.
//
// Ported from llamatravel.com's client, keeping the parts every site needs:
// slug lookup, retries on Tour Manager's transient failures, extras in Tour
// Manager's order and excursion prices (both over REST, which GraphQL doesn't
// expose reliably), and hiding unsynced duplicate departures. Caching is the
// caller's: pass `init` (for example Next's `{ next: { revalidate, tags } }`).

import { getHolidayFieldDisplayValue } from "./helpers.ts";
// Types.
//
import type { HolidayData, HolidayDeparture, HolidayExtra, HolidayExtraPrice } from "./types.ts";
// Properties.
//
export type TourManagerConnection = {
  /** The tenant's GraphQL endpoint, ending `/graphql`. */
  graphqlEndpoint: string;
  apiKey: string;
};

export type FetchTourManagerHolidayOptions = {
  connection: TourManagerConnection;
  /** The holiday's slug in Tour Manager (case-insensitive). */
  slug: string;
  /** Extra `fetch` options for every request, such as cache settings. */
  init?: RequestInit & Record<string, unknown>;
  /** Per attempt. Defaults to 12s for the holiday and 8s for REST calls. */
  timeoutMs?: number;
  /** Defaults to the global `fetch`. */
  fetch?: typeof fetch;
};
// Main variables.
//
const HOLIDAY_TIMEOUT_MS = 12_000;
const REST_TIMEOUT_MS = 8_000;
const NETWORK_RETRIES = 2;
const SERVER_ERROR_RETRIES = 1;
const TIMEOUT_RETRIES = 1;
const RETRY_BACKOFF_MS = 300;
const PRICE_BATCH_SIZE = 6;

const FIELDS = `fragment F on FieldData { __typename name ... on StringFieldData { string: value } ... on NumberFieldData { number: value } ... on BoolFieldData { bool: value } ... on StringListFieldData { values: value } }`;

// Only what the adapter reads. Extra prices are not selected: Tour Manager's
// `Extra.extraPrices` errors server-side and would fail the whole query.
export const TOUR_MANAGER_HOLIDAY_QUERY = `${FIELDS}
query precapHoliday($id: ID!) {
  holiday(id: $id) {
    id slug name code fields { ...F }
    locations { name category { name } images { title published cta: link(transform: { width: 900, height: 900 }) } }
    holiday_content: content(published: true) { title content category { slug } }
    images { title tags published hero: link(transform: { width: 1920, height: 658 }) card: link(transform: { width: 400, height: 300 }) }
    versions(published: true) {
      id fields { ...F }
      elements { is_package options { name leadPrice(currency: "GBP") { value } } }
      accommodations { name fields { ...F } roomTypes { prices(currency: "GBP", published: true) { value } } }
      extras {
        id name code introduction description fields { ...F } categories { name slug }
        images { title card: link(transform: { width: 532, height: 315 }) gallery: link(transform: { width: 1000, height: 620 }) }
      }
      itinerary { title description S: start_day E: end_day content { images { title gallery: link(transform: { width: 1300, height: 700 }) } } }
      departures(onlyFuture: true, onlyAvailable: true, published: true, orderBy: [{ column: START, order: ASC }]) {
        start end fields { ...F }
        elements { element { is_package } prices { currency value previous_value option { name } } }
      }
    }
  }
}`;

const SLUG_QUERY = `query precapHolidayBySlug($slug: String!) { holiday(slug: $slug) { id slug } }`;
// Functions.
//
/** Tour Manager could not be reached or answered with an error, as opposed to
 * answering that a holiday doesn't exist. */
export class TourManagerUnavailableError extends Error {
  constructor(message: string, options?: { cause?: unknown }) {
    super(message, options);
    this.name = "TourManagerUnavailableError";
  }
}

const sleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

/** Retries dropped sockets (twice), 5xx (once) and timeouts (`timeoutRetries`).
 * 4xx and GraphQL errors are real answers and are never retried. */
const fetchWithRetry = async function fetchWithRetry(
  doFetch: typeof fetch,
  url: string,
  init: RequestInit,
  timeoutMs: number,
  timeoutRetries: number,
): Promise<Response> {
  const used = { network: 0, server: 0, timeout: 0 };
  const retry = async (kind: keyof typeof used, limit: number): Promise<boolean> => {
    if (used[kind] >= limit) {
      return false;
    }
    used[kind] += 1;
    await sleep(RETRY_BACKOFF_MS * (used.network + used.server + used.timeout));
    return true;
  };

  for (;;) {
    let res: Response;
    try {
      res = await doFetch(url, { ...init, signal: AbortSignal.timeout(timeoutMs) });
    } catch (error) {
      const isTimeout = error instanceof Error && error.name === "TimeoutError";
      if (await retry(isTimeout ? "timeout" : "network", isTimeout ? timeoutRetries : NETWORK_RETRIES)) {
        continue;
      }
      throw error;
    }

    if (res.status >= 500 && (await retry("server", SERVER_ERROR_RETRIES))) {
      continue;
    }
    return res;
  }
};

const isExcursion = function isExcursion(extra: HolidayExtra): boolean {
  return (extra.categories ?? []).some((category) => category?.slug === "excursion" || category?.name === "Excursion");
};

/** Where Tour Manager has synced a departure (it has a `date_code`), an
 * unsynced one on the same start day is a duplicate. */
export const withoutUnsyncedDuplicateDepartures = function withoutUnsyncedDuplicateDepartures<
  T extends HolidayDeparture,
>(departures: T[] | null | undefined): T[] {
  const list = Array.isArray(departures) ? departures : [];
  const day = (departure: T) => (departure.start ?? "").slice(0, 10);
  const code = (departure: T) => getHolidayFieldDisplayValue(departure.fields, "date_code")?.trim() ?? "";
  const synced = new Set(list.filter((departure) => day(departure) && code(departure)).map(day));

  return synced.size ? list.filter((departure) => !(synced.has(day(departure)) && !code(departure))) : list;
};

/**
 * Fetches a holiday by slug, ready for `buildPrecapTour`. Resolves null when
 * Tour Manager has no such holiday; throws `TourManagerUnavailableError` when
 * it can't be reached, so a caller never caches an outage as "not found".
 */
export const fetchTourManagerHoliday = async function fetchTourManagerHoliday({
  connection,
  slug,
  init = {},
  timeoutMs = HOLIDAY_TIMEOUT_MS,
  fetch: doFetch = globalThis.fetch,
}: FetchTourManagerHolidayOptions): Promise<HolidayData | null> {
  const endpoint = connection.graphqlEndpoint.trim().replace(/\/+$/, "");
  const restBase = endpoint.replace(/\/graphql$/i, "");
  const auth = `Bearer ${connection.apiKey.trim()}`;
  const restTimeout = Math.min(timeoutMs, REST_TIMEOUT_MS);

  const graphql = async <T>(query: string, variables: Record<string, unknown>): Promise<T | undefined> => {
    let res: Response;
    try {
      res = await fetchWithRetry(
        doFetch,
        endpoint,
        {
          ...init,
          method: "POST",
          headers: { "Content-Type": "application/json", Accept: "application/json", Authorization: auth },
          body: JSON.stringify({ query, variables }),
        },
        timeoutMs,
        TIMEOUT_RETRIES,
      );
    } catch (error) {
      throw new TourManagerUnavailableError("Tour Manager request failed.", { cause: error });
    }
    if (!res.ok) {
      throw new TourManagerUnavailableError(`Tour Manager responded with HTTP ${res.status}.`);
    }

    const json = (await res.json()) as { data?: T; errors?: Array<{ message?: string }> };
    if (json.errors?.length) {
      throw new TourManagerUnavailableError(
        json.errors.map((entry) => entry.message).filter(Boolean).join("; ") || "Tour Manager returned an error.",
      );
    }
    return json.data;
  };

  // REST calls are best effort: a failure leaves the API's order or no price.
  const rest = async <T>(path: string): Promise<T | null> => {
    try {
      const res = await fetchWithRetry(
        doFetch,
        `${restBase}${path}`,
        // Without Accept, Laravel answers errors with a redirect to its SPA.
        { ...init, headers: { Accept: "application/json", Authorization: auth } },
        restTimeout,
        0,
      );
      return res.ok ? ((await res.json()) as T) : null;
    } catch {
      return null;
    }
  };

  const wanted = slug.trim().toLowerCase();
  const found = await graphql<{ holiday?: { id?: string | null; slug?: string | null } | null }>(SLUG_QUERY, {
    slug: wanted,
  });
  const id = found?.holiday?.id?.trim();
  if (!id || found?.holiday?.slug?.trim().toLowerCase() !== wanted) {
    return null;
  }

  const holiday = (await graphql<{ holiday?: HolidayData | null }>(TOUR_MANAGER_HOLIDAY_QUERY, { id }))?.holiday;
  if (!holiday) {
    return null;
  }

  const versions = (holiday.versions ?? []).filter((version) => version.id && version.extras?.length);

  // Extras in Tour Manager's own order (GraphQL's relation is unordered).
  await Promise.all(
    versions.map(async (version) => {
      const json = await rest<{ data?: Array<{ id?: string | null }> | null }>(
        `/holiday_version/${encodeURIComponent(version.id as string)}/extras?sort=ordering&order=asc&limit=100`,
      );
      const order = new Map((json?.data ?? []).flatMap((extra, at) => (extra?.id ? [[extra.id, at] as const] : [])));
      if (order.size) {
        const last = Number.MAX_SAFE_INTEGER;
        version.extras?.sort((a, b) => (order.get(a.id ?? "") ?? last) - (order.get(b.id ?? "") ?? last));
      }
    }),
  );

  // Excursion prices, in small batches. REST sends `value` as a string.
  const excursions = versions.flatMap((version) => version.extras ?? []).filter((extra) => extra.id && isExcursion(extra));
  for (let at = 0; at < excursions.length; at += PRICE_BATCH_SIZE) {
    await Promise.all(
      excursions.slice(at, at + PRICE_BATCH_SIZE).map(async (extra) => {
        const json = await rest<{ data?: Array<HolidayExtraPrice & { value?: unknown }> | null }>(
          `/extras/${encodeURIComponent(extra.id as string)}/prices?limit=100`,
        );
        if (json) {
          extra.extraPrices = (json.data ?? [])
            .filter((price) => price?.currency === "GBP")
            .map((price) => ({ ...price, value: Number(price.value) }))
            .filter((price) => Number.isFinite(price.value));
        }
      }),
    );
  }

  for (const version of holiday.versions ?? []) {
    if (version.departures) {
      version.departures = withoutUnsyncedDuplicateDepartures(version.departures);
    }
  }

  return holiday;
};
