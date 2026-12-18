"use client";

import React, { useCallback, useEffect, useState } from "react";
import { PrecapExplorer } from "@mrzen/precap/react";
import { useHostedIntegrations } from "@/app/ui/useHostedIntegrations";
// Types.
//
import type { PrecapTour } from "@mrzen/precap";
import type { PrecapEvent } from "@mrzen/precap/react";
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
  operator: string;
  shareEnabled: boolean;
  emailEnabled: boolean;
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
  operator,
  shareEnabled,
  emailEnabled,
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

  const onEvent = useCallback((event: PrecapEvent) => post({ precap: 1, type: "event", event }), [post]);
  const onSeeDates = useCallback(
    (month: string) => post({ precap: 1, type: "see_dates", month, sectionId: bookingSectionId }),
    [post, bookingSectionId],
  );
  // Analytics go to the host page's dataLayer, and "See dates" to the host
  // page, through the loader; opened directly, the explorer handles both.
  const integrations = useHostedIntegrations({
    tenantId,
    chatEnabled,
    saveEnabled,
    turnstileSiteKey,
    pageUrl,
    bookingSectionId,
    operator,
    shareEnabled,
    emailEnabled,
    tourSlug: tour.slug,
    onEvent: parentOrigin ? onEvent : undefined,
    onSeeDates: parentOrigin ? onSeeDates : undefined,
  });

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
