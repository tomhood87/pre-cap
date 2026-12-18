"use client";

import React, { useState } from "react";
import { PrecapExplorer } from "@mrzen/precap/react";
import { useHostedIntegrations } from "@/app/ui/useHostedIntegrations";
// Types.
//
import type { PrecapSnapshot, PrecapTour } from "@mrzen/precap";
// Properties.
//
type PlaySharedProps = {
  tour: PrecapTour;
  snapshot: PrecapSnapshot;
  label: string;
  tenantId: string;
  pageUrl: string | null;
  chatEnabled: boolean;
  saveEnabled: boolean;
  bookingSectionId: string | null;
  turnstileSiteKey: string | null;
  operator: string;
  shareEnabled: boolean;
  emailEnabled: boolean;
};
// Functions.
//
/** "Play Tom's trip": the explorer opened on the frozen trip, story first. */
export const PlayShared = ({ tour, snapshot, label, ...options }: PlaySharedProps) => {
  const [isOpen, setIsOpen] = useState(false);
  const integrations = useHostedIntegrations({ ...options, tourSlug: tour.slug });

  return (
    <>
      <button type="button" className="btn" onClick={() => setIsOpen(true)} aria-haspopup="dialog">
        {label}
      </button>
      {isOpen ? <PrecapExplorer tour={tour} snapshot={snapshot} integrations={integrations} onClose={() => setIsOpen(false)} /> : null}
    </>
  );
};
