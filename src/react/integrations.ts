// What a host site plugs into Precap. Everything is optional: with none of it
// Precap still works, telling the story from the tour data, answering the
// chat from its built-in rules (if the chat endpoint is missing) and keeping
// a "saved" trip on the visitor's device.

// Types.
//
import type { ReactNode } from "react";
import type { PrecapShareFormat, PrecapSnapshot } from "../types.ts";
// Properties.
//
export type PrecapEvent = {
  /** What happened: open, wizard_step, build, slide_view, extra_toggle,
   * chat_open, chat_question, save, see_dates, finish or restart. */
  action: string;
  tourCode: string;
  detail: Record<string, unknown>;
};

/** A bot check (Cloudflare Turnstile on the Llama site) for chat and saving. */
export type PrecapChallenge = {
  /** False leaves the widget out and sends no token. */
  enabled: boolean;
  render: (props: { id: string; action: string; className?: string }) => ReactNode;
  /** The current token for a rendered widget, or "" if it is not solved yet. */
  getToken: (id: string) => string;
  /** Tokens are single use; reset after sending one. */
  reset: (id: string) => void;
};

/** The trip a visitor asks to have emailed, flattened for a form service. */
export type PrecapSavedTrip = {
  email: string;
  first_name: string;
  marketing_consent: "yes" | "no";
  tour: string;
  tour_code: string;
  page: string;
  month: string;
  hotels: string;
  travellers: string;
  extras: string;
  favourite_photos: string;
  estimate_per_person: string;
  /** Numeric estimate, for analytics values. */
  estimate_value: number;
  /** Set on a quote request (see `PrecapQuoteRequest`); absent on a postcard save. */
  request?: "quote";
  /** Quote requests only: the departure picked, as text. */
  departure?: string;
  phone?: string;
  /** Quote requests only: "email", "phone" or "whatsapp". */
  contact_method?: string;
  notes?: string;
  /** The hosted share link for this trip, when there is one. */
  share_url?: string;
};

/** A frozen, hosted copy of a visitor's trip that anyone can open and play. */
export type PrecapShareLink = {
  id: string;
  /** The page a friend opens: it plays this trip, whatever has changed since. */
  url: string;
  /** The flat, self-playing version of the trip (no interaction needed). */
  reel: string;
  /** One picture per social format, ready to post or download. */
  images: Record<PrecapShareFormat, string>;
};

export type PrecapShare = {
  /** Stores the snapshot and returns its link. Resolves null when it could
   * not be made. `challengeId` names the bot-check widget to read. */
  createLink: (snapshot: PrecapSnapshot, challengeId: string) => Promise<PrecapShareLink | null>;
  /** Emails the link to friends on the visitor's behalf. Leave it out when
   * the host cannot send email: the explorer opens the visitor's own mail app
   * instead. Resolves true once the mail was accepted. */
  emailFriends?: (input: { link: PrecapShareLink; to: string[]; message: string; replyTo: string }) => Promise<boolean>;
};

export type PrecapIntegrations = {
  /** POST endpoint for chat questions. Defaults to `/api/precap/chat`. */
  chatEndpoint?: string;
  challenge?: PrecapChallenge;
  /** Sends a saved trip somewhere (email service, CRM). Resolves true when
   * it was accepted. Without it a save stays on the visitor's device. */
  saveTrip?: (trip: PrecapSavedTrip, challengeId: string) => Promise<boolean>;
  /** Analytics. Defaults to a `precap` event on `window.dataLayer`. */
  onEvent?: (event: PrecapEvent) => void;
  /** Where "See dates and book" goes: a section on the tour page to scroll to,
   * or failing that the tour page itself. `onSeeDates` replaces both, for a
   * host that handles it itself (the embed tells the page to scroll). */
  booking?: { sectionId?: string; onSeeDates?: (month: string) => void };
  /** The tour page's absolute URL, for the summary, saves and booking link.
   * Defaults to this page's origin plus `tour.path`; set it inside an iframe. */
  pageUrl?: string;
  /** The operator's name as visitors know it ("Altura Journeys"): printed on
   * the postcard and in the quote form. */
  operator?: string;
  /** Hosted share links. Without it the Share button is left out. */
  share?: PrecapShare;
};
