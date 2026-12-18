"use client";

import React, { Suspense, lazy, useEffect, useState } from "react";
import { setPrecapEventHandler, trackPrecap } from "./client.ts";
import { PrecapContext } from "./context.ts";
// Types.
//
import type { PrecapSnapshot, PrecapTour } from "../types.ts";
import type { PrecapIntegrations } from "./integrations.ts";
// Properties.
//
export type PrecapExplorerProps = {
  tour: PrecapTour;
  integrations?: PrecapIntegrations;
  /** Opens straight into this trip's story, as a friend following a share
   * link sees it. Nothing is read from or kept on the viewer's device. */
  snapshot?: PrecapSnapshot;
  /** The visitor closed the explorer. */
  onClose: () => void;
};
// Main variables.
//
const PrecapOverlay = lazy(() => import("./Overlay.tsx"));
const NO_INTEGRATIONS: PrecapIntegrations = {};
// Functions.
//
/**
 * The explorer on its own, open from the first render, for hosts that draw
 * their own button: the hosted embed renders this full screen in its iframe.
 * Sends the `open` event on mount. Renders nothing on the server: the overlay
 * lives in a portal on `document.body`.
 */
export const PrecapExplorer = ({ tour, integrations = NO_INTEGRATIONS, snapshot, onClose }: PrecapExplorerProps) => {
  const [isMounted, setIsMounted] = useState(false);

  useEffect(() => {
    setIsMounted(true);
  }, []);

  useEffect(() => {
    setPrecapEventHandler(integrations.onEvent);
    return () => setPrecapEventHandler();
  }, [integrations.onEvent]);

  useEffect(() => {
    trackPrecap("open", tour.code);
  }, [tour.code]);

  if (!isMounted) {
    return null;
  }

  return (
    <PrecapContext.Provider value={integrations}>
      <Suspense fallback={null}>
        <PrecapOverlay tour={tour} snapshot={snapshot} onClose={onClose} />
      </Suspense>
    </PrecapContext.Provider>
  );
};
