"use client";

import React, { useState } from "react";
import { PrecapExplorer } from "@mrzen/precap/react";
import { useHostedIntegrations } from "@/app/ui/useHostedIntegrations";
// Types.
//
import type { PrecapTour } from "@mrzen/precap";
// Properties.
//
type PrecapPageProps = {
  tour: PrecapTour;
  tenantId: string;
  pageUrl: string | null;
  chatEnabled: boolean;
  saveEnabled: boolean;
  bookingSectionId: string | null;
  turnstileSiteKey: string | null;
  operator: string;
  shareEnabled: boolean;
  emailEnabled: boolean;
  label: string;
};
// Functions.
//
/** "Open the story" on a Precap page: the explorer over the page, on demand. */
export const PrecapPage = ({ tour, label, ...options }: PrecapPageProps) => {
  const [isOpen, setIsOpen] = useState(false);
  const integrations = useHostedIntegrations({ ...options, tourSlug: tour.slug });

  return (
    <>
      <button type="button" className="btn" onClick={() => setIsOpen(true)} aria-haspopup="dialog">
        {label}
      </button>
      {isOpen ? <PrecapExplorer tour={tour} integrations={integrations} onClose={() => setIsOpen(false)} /> : null}
    </>
  );
};
