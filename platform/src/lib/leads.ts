import "server-only";

import { createHmac } from "node:crypto";
// Types.
//
import type { PrecapSavedTrip } from "@mrzen/precap/react";
import type { Tenant } from "./tenants/types";
// Main variables.
//
const BASIN_URL = "https://usebasin.com/f/";
const TIMEOUT_MS = 10_000;
const FIELD_LIMIT = 2000;
const EMAIL = /^[^\s@]{1,64}@[^\s@]{1,190}\.[^\s@]{2,}$/;
// Functions.
//
/** Validates a saved trip from the browser: strings only, trimmed, bounded. */
export const readSavedTrip = function readSavedTrip(value: unknown): PrecapSavedTrip | null {
  const input = (value ?? {}) as Record<string, unknown>;
  const text = (key: string) => (typeof input[key] === "string" ? (input[key] as string).trim().slice(0, FIELD_LIMIT) : "");
  const email = text("email");
  if (!EMAIL.test(email)) {
    return null;
  }

  return {
    email,
    first_name: text("first_name"),
    marketing_consent: input.marketing_consent === "yes" ? "yes" : "no",
    tour: text("tour"),
    tour_code: text("tour_code"),
    page: text("page"),
    month: text("month"),
    hotels: text("hotels"),
    travellers: text("travellers"),
    extras: text("extras"),
    favourite_photos: text("favourite_photos"),
    estimate_per_person: text("estimate_per_person"),
    estimate_value: Number.isFinite(Number(input.estimate_value)) ? Number(input.estimate_value) : 0,
    // Quote requests carry how to reach the visitor; a postcard save has none of these.
    ...(input.request === "quote"
      ? {
          request: "quote" as const,
          departure: text("departure"),
          phone: text("phone"),
          contact_method: ["email", "phone", "whatsapp"].includes(text("contact_method")) ? text("contact_method") : "email",
          notes: text("notes"),
        }
      : {}),
    // Only a link to one of our own shared trips is passed on.
    ...(/^https?:\/\/[^\s]+\/t\/[a-z0-9]{12}$/.test(text("share_url")) ? { share_url: text("share_url") } : {}),
  };
};

/** Sends a saved trip to the tenant's lead destination. True when accepted. */
export const deliverLead = async function deliverLead(tenant: Tenant, trip: PrecapSavedTrip): Promise<boolean> {
  const destination = tenant.leads;
  const body = JSON.stringify({ tenant: tenant.id, source: "precap", ...trip });

  try {
    if (destination.kind === "basin") {
      const res = await fetch(`${BASIN_URL}${encodeURIComponent(destination.formId)}`, {
        method: "POST",
        headers: { "Content-Type": "application/json", Accept: "application/json" },
        body,
        signal: AbortSignal.timeout(TIMEOUT_MS),
      });
      return res.ok;
    }

    if (destination.kind === "webhook") {
      const url = tenant.secrets.webhookUrl?.trim() || (destination.urlEnv ? process.env[destination.urlEnv]?.trim() : "");
      if (!url || !/^https:\/\//.test(url)) {
        console.error(`[precap] ${tenant.id}: no webhook URL for saved trips.`);
        return false;
      }

      const secret =
        tenant.secrets.webhookSecret?.trim() || (destination.secretEnv ? process.env[destination.secretEnv]?.trim() : "");
      const headers: Record<string, string> = { "Content-Type": "application/json" };
      if (secret) {
        headers["X-Precap-Signature"] = `sha256=${createHmac("sha256", secret).update(body).digest("hex")}`;
      }

      const res = await fetch(url, { method: "POST", headers, body, signal: AbortSignal.timeout(TIMEOUT_MS) });
      return res.ok;
    }
  } catch (error) {
    console.error(`[precap] ${tenant.id}: lead delivery failed`, error);
  }

  return false;
};
