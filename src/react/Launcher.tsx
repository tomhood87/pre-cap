"use client";

import React, { Suspense, lazy, useCallback, useEffect, useRef, useState } from "react";
import { SparklesIcon, XMarkIcon } from "@heroicons/react/24/solid";
import {
  PRECAP_SEEN_KEY,
  prefersReducedMotion,
  readStored,
  setPrecapEventHandler,
  trackPrecap,
  writeStored,
} from "./client.ts";
import { PrecapContext } from "./context.ts";
// Types.
//
import type { PrecapTour } from "../types.ts";
import type { PrecapIntegrations } from "./integrations.ts";
// Properties.
//
export type PrecapLauncherLabels = {
  title?: string;
  subtitle?: string;
  /** The first-visit tip beside the button. */
  tip?: string;
};

export type PrecapLauncherProps = {
  tour: PrecapTour;
  integrations?: PrecapIntegrations;
  labels?: PrecapLauncherLabels;
};
// Main variables.
//
// The overlay is its own chunk: nothing of it loads with the page, only when
// the visitor shows interest in the button (or opens it). It only ever renders
// after a click, so it never runs on the server.
const loadOverlay = () => import("./Overlay.tsx");
const PrecapOverlay = lazy(loadOverlay);
const NO_INTEGRATIONS: PrecapIntegrations = {};
const DEFAULT_LABELS: Required<PrecapLauncherLabels> = {
  title: "Get inspired",
  subtitle: "Your trip tells a story",
  tip: "See this trip as a story, built from your answers.",
};
// Wait for the page to settle before drawing the eye to the button.
const NUDGE_DELAY_MS = 2500;
const TIP_DURATION_MS = 9000;
// Functions.
//
const thumbnailUrl = function thumbnailUrl(tour: PrecapTour): string | null {
  const photo = tour.photos[tour.heroPhotos[0] ?? 0];
  return photo ? `${tour.photoBase}${photo.src}?width=112&height=112&aspect_ratio=1%3A1&crop_gravity=center&quality=70` : null;
};

export const PrecapLauncher = ({ tour, integrations = NO_INTEGRATIONS, labels }: PrecapLauncherProps) => {
  const [isOpen, setIsOpen] = useState(false);
  const [isNudging, setIsNudging] = useState(false);
  const [isTipVisible, setIsTipVisible] = useState(false);
  const buttonRef = useRef<HTMLButtonElement | null>(null);
  const thumbnail = thumbnailUrl(tour);
  const text = { ...DEFAULT_LABELS, ...labels };

  const prefetch = useCallback(() => {
    void loadOverlay();
  }, []);

  const open = () => {
    setIsOpen(true);
    setIsNudging(false);
    setIsTipVisible(false);
    writeStored(PRECAP_SEEN_KEY, true);
    trackPrecap("open", tour.code);
  };

  const close = useCallback(() => {
    setIsOpen(false);
    // Hand focus back to the button that opened the dialog.
    window.requestAnimationFrame(() => buttonRef.current?.focus());
  }, []);

  useEffect(() => {
    setPrecapEventHandler(integrations.onEvent);
    return () => setPrecapEventHandler();
  }, [integrations.onEvent]);

  useEffect(() => {
    if (readStored<boolean>(PRECAP_SEEN_KEY)) {
      return;
    }

    const nudge = window.setTimeout(() => {
      setIsNudging(!prefersReducedMotion());
      setIsTipVisible(true);
    }, NUDGE_DELAY_MS);
    const hideTip = window.setTimeout(() => setIsTipVisible(false), NUDGE_DELAY_MS + TIP_DURATION_MS);

    return () => {
      window.clearTimeout(nudge);
      window.clearTimeout(hideTip);
    };
  }, []);

  return (
    <>
      <div
        className={[
          "precap-launcher",
          isNudging ? "precap-launcher--nudge" : "",
          isOpen ? "precap-launcher--hidden" : "",
        ]
          .filter(Boolean)
          .join(" ")}
      >
        <button
          ref={buttonRef}
          type="button"
          className="precap-launcher__button"
          aria-haspopup="dialog"
          aria-label={`${text.title}: explore ${tour.name} as a story`}
          onClick={open}
          onPointerEnter={prefetch}
          onFocus={prefetch}
          onTouchStart={prefetch}
        >
          <span
            className="precap-launcher__photo"
            style={thumbnail ? { backgroundImage: `url("${thumbnail}")` } : undefined}
            aria-hidden="true"
          >
            <SparklesIcon className="precap-launcher__icon" />
          </span>
          <span className="precap-launcher__text" aria-hidden="true">
            <b>{text.title}</b>
            <small>{text.subtitle}</small>
          </span>
        </button>
        {isTipVisible ? (
          <p className="precap-launcher__tip" role="status">
            <span>{text.tip}</span>
            <button
              type="button"
              className="precap-launcher__tip-close"
              aria-label="Dismiss"
              onClick={() => {
                setIsTipVisible(false);
                setIsNudging(false);
              }}
            >
              <XMarkIcon aria-hidden="true" />
            </button>
          </p>
        ) : null}
      </div>
      {isOpen ? (
        <PrecapContext.Provider value={integrations}>
          <Suspense fallback={null}>
            <PrecapOverlay tour={tour} onClose={close} />
          </Suspense>
        </PrecapContext.Provider>
      ) : null}
    </>
  );
};
