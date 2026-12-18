"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import { PrecapExplorer } from "@mrzen/precap/react";
import { TurnstileWidget, getTurnstileToken, resetTurnstile } from "./turnstile";
// Types.
//
import type { PrecapTour } from "@mrzen/precap";
import type { PrecapEvent, PrecapIntegrations, PrecapSavedTrip } from "@mrzen/precap/react";
// Properties.
//
type EmbedExplorerProps = {
  tour: PrecapTour;
  tenantId: string;
  /** The tour page on the tenant's site, already checked against its origins. */
  pageUrl: string | null;
  parentOrigin: string | null;
  chatEnabled: boolean;
  saveEnabled: boolean;
  bookingSectionId: string | null;
  turnstileSiteKey: string | null;
};

/** Everything the iframe tells the page that framed it. */
export type PrecapEmbedMessage =
  | { precap: 1; type: "ready" }
  | { precap: 1; type: "close" }
  | { precap: 1; type: "event"; event: PrecapEvent }
  | { precap: 1; type: "see_dates"; month: string; sectionId: string | null };
// Functions.
//
export const EmbedExplorer = ({
  tour,
  tenantId,
  pageUrl,
  parentOrigin,
  chatEnabled,
  saveEnabled,
  bookingSectionId,
  turnstileSiteKey,
}: EmbedExplorerProps) => {
  const [isOpen, setIsOpen] = useState(true);

  // Messages only ever go to the tenant origin the page URL was checked
  // against, never to "*".
  const post = useCallback(
    (message: PrecapEmbedMessage) => {
      if (parentOrigin && window.parent !== window) {
        window.parent.postMessage(message, parentOrigin);
      }
    },
    [parentOrigin],
  );

  const integrations = useMemo<PrecapIntegrations>(() => {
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
      // Analytics go to the host page's dataLayer, through the loader.
      onEvent: (event) => post({ precap: 1, type: "event", event }),
      booking: parentOrigin
        ? { onSeeDates: (month) => post({ precap: 1, type: "see_dates", month, sectionId: bookingSectionId }) }
        : { sectionId: bookingSectionId ?? undefined },
      pageUrl: pageUrl ?? undefined,
    };
  }, [tenantId, chatEnabled, saveEnabled, turnstileSiteKey, post, parentOrigin, bookingSectionId, pageUrl]);

  const close = useCallback(() => {
    if (parentOrigin && window.parent !== window) {
      post({ precap: 1, type: "close" });
    } else {
      setIsOpen(false);
    }
  }, [parentOrigin, post]);

  useEffect(() => {
    post({ precap: 1, type: "ready" });
  }, [post]);

  if (!isOpen) {
    // Opened directly rather than framed: offer the way back in.
    return (
      <p className="precap-embed__message">
        <button type="button" onClick={() => setIsOpen(true)}>
          Open {tour.name} again
        </button>
      </p>
    );
  }

  return <PrecapExplorer tour={tour} integrations={integrations} onClose={close} />;
};
