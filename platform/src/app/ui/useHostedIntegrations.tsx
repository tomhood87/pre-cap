"use client";

import React, { useMemo } from "react";
import { TurnstileWidget, getTurnstileToken, resetTurnstile } from "./turnstile";
// Types.
//
import type { PrecapEvent, PrecapIntegrations, PrecapSavedTrip } from "@mrzen/precap/react";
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
  onEvent?: (event: PrecapEvent) => void;
  onSeeDates?: (month: string) => void;
};
// Functions.
//
/** The explorer's integrations when this platform hosts it: chat and saves
 * through the /v1 API, Turnstile on this domain. Used by the embed and the
 * standalone Precap page. */
export const useHostedIntegrations = function useHostedIntegrations({
  tenantId,
  chatEnabled,
  saveEnabled,
  turnstileSiteKey,
  pageUrl,
  bookingSectionId,
  onEvent,
  onSeeDates,
}: HostedIntegrationOptions): PrecapIntegrations {
  return useMemo<PrecapIntegrations>(() => {
    const saveTrip = async (trip: PrecapSavedTrip, challengeId: string): Promise<boolean> => {
      const res = await fetch(`/v1/save/${tenantId}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ trip, token: getTurnstileToken(challengeId) }),
      }).catch(() => null);
      return Boolean(res?.ok);
    };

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
    };
  }, [tenantId, chatEnabled, saveEnabled, turnstileSiteKey, pageUrl, bookingSectionId, onEvent, onSeeDates]);
};
