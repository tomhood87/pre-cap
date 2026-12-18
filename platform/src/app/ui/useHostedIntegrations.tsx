"use client";

import React, { useMemo, useRef } from "react";
import { TurnstileWidget, getTurnstileToken, resetTurnstile } from "./turnstile";
// Types.
//
import type { PrecapEvent, PrecapIntegrations, PrecapSavedTrip, PrecapShareLink } from "@mrzen/precap/react";
// Properties.
//
export type HostedIntegrationOptions = {
  tenantId: string;
  chatEnabled: boolean;
  saveEnabled: boolean;
  turnstileSiteKey: string | null;
  /** The tour page on the site, for links and saves. */
  pageUrl: string | null;
  bookingSectionId: string | null;
  /** The operator's name, for the postcard and the quote form. */
  operator: string;
  /** Hosted share links (they need the database). */
  shareEnabled: boolean;
  /** The server can email friends (a mail provider is configured). */
  emailEnabled: boolean;
  /** The tour being explored: a share is rebuilt from it on the server. */
  tourSlug: string;
  onEvent?: (event: PrecapEvent) => void;
  onSeeDates?: (month: string) => void;
};

type ShareResponse = PrecapShareLink & { pass?: string | null };
// Functions.
//
/** The explorer's integrations when this platform hosts it: chat, saves and
 * share links through the /v1 API, Turnstile on this domain. Used by the
 * embed and the standalone Precap pages. */
export const useHostedIntegrations = function useHostedIntegrations({
  tenantId,
  chatEnabled,
  saveEnabled,
  turnstileSiteKey,
  pageUrl,
  bookingSectionId,
  operator,
  shareEnabled,
  emailEnabled,
  tourSlug,
  onEvent,
  onSeeDates,
}: HostedIntegrationOptions): PrecapIntegrations {
  // The bot-check pass that came with each link: emailing it needs one.
  const passes = useRef(new Map<string, string>());

  return useMemo<PrecapIntegrations>(() => {
    const saveTrip = async (trip: PrecapSavedTrip, challengeId: string): Promise<boolean> => {
      const res = await fetch(`/v1/save/${tenantId}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ trip, token: getTurnstileToken(challengeId) }),
      }).catch(() => null);
      return Boolean(res?.ok);
    };

    const share: PrecapIntegrations["share"] = shareEnabled
      ? {
          createLink: async (snapshot, challengeId) => {
            const res = await fetch(`/v1/share/${tenantId}`, {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ slug: tourSlug, snapshot, token: getTurnstileToken(challengeId) }),
            }).catch(() => null);
            if (!res?.ok) {
              return null;
            }

            const { pass, ...link } = (await res.json()) as ShareResponse;
            if (pass) {
              passes.current.set(link.id, pass);
            }
            return link;
          },
          emailFriends: emailEnabled
            ? async ({ link, to, message, replyTo }) => {
                const res = await fetch(`/v1/share/${tenantId}/email`, {
                  method: "POST",
                  headers: { "Content-Type": "application/json" },
                  body: JSON.stringify({ id: link.id, to, message, replyTo, pass: passes.current.get(link.id) ?? "" }),
                }).catch(() => null);
                return Boolean(res?.ok);
              }
            : undefined,
        }
      : undefined;

    return {
      chatEndpoint: chatEnabled ? `/v1/chat/${tenantId}` : undefined,
      challenge: turnstileSiteKey
        ? {
            enabled: true,
            render: ({ id, action, className }) => (
              <TurnstileWidget id={id} action={action} className={className} siteKey={turnstileSiteKey} />
            ),
            getToken: getTurnstileToken,
            reset: resetTurnstile,
          }
        : undefined,
      saveTrip: saveEnabled ? saveTrip : undefined,
      onEvent,
      booking: onSeeDates ? { onSeeDates } : { sectionId: bookingSectionId ?? undefined },
      pageUrl: pageUrl ?? undefined,
      operator,
      share,
    };
  }, [
    tenantId,
    chatEnabled,
    saveEnabled,
    turnstileSiteKey,
    pageUrl,
    bookingSectionId,
    operator,
    shareEnabled,
    emailEnabled,
    tourSlug,
    onEvent,
    onSeeDates,
  ]);
};
