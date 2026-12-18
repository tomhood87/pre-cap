// Browser helpers shared by the Precap components: storage that never
// throws (private windows, blocked site data) and analytics events.

// Types.
//
import type { PrecapEvent } from "./integrations.ts";
// Main variables.
//
export const PRECAP_SEEN_KEY = "precap:seen";
export const PRECAP_EVENT = "precap";
// Functions.
//
export const readStored = function readStored<T>(key: string): T | null {
  try {
    const raw = window.localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : null;
  } catch {
    return null;
  }
};

export const writeStored = function writeStored(key: string, value: unknown): void {
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Storage is a convenience here; the explorer works without it.
  }
};

export const tourStorageKey = function tourStorageKey(slug: string): string {
  return `precap:${slug}`;
};

/** The default: one `precap` dataLayer event per interaction, told apart by
 * `precap_action`. A push made before GTM loads is queued and replayed. */
const pushToDataLayer = function pushToDataLayer({ action, tourCode, detail }: PrecapEvent): void {
  const target = window as Window & { dataLayer?: Array<Record<string, unknown>> };
  (target.dataLayer = target.dataLayer || []).push({
    event: PRECAP_EVENT,
    precap_action: action,
    tour_code: tourCode,
    ...detail,
  });
};

// One launcher per page, so one handler; the launcher sets it from the host's
// `onEvent` integration.
let eventHandler: (event: PrecapEvent) => void = pushToDataLayer;

export const setPrecapEventHandler = function setPrecapEventHandler(handler?: (event: PrecapEvent) => void): void {
  eventHandler = handler ?? pushToDataLayer;
};

/** Reports an interaction. Payloads carry choices, never what the visitor
 * typed. Analytics must never break the story, so failures are swallowed. */
export const trackPrecap = function trackPrecap(
  action: string,
  tourCode: string,
  detail: Record<string, unknown> = {},
): void {
  try {
    eventHandler({ action, tourCode, detail });
  } catch {
    // Ignore: a broken analytics hook should not stop the explorer.
  }
};

export const prefersReducedMotion = function prefersReducedMotion(): boolean {
  return typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
};
