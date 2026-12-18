"use client";

import React, { useEffect, useState } from "react";
import { introPhotos, monthName, photoCaption, photoUrl } from "../compose.ts";
// Types.
//
import type { PrecapAnswers, PrecapTour } from "../types.ts";
// Properties.
//
type PrecapBuildProps = {
  tour: PrecapTour;
  answers: PrecapAnswers;
  reduced: boolean;
  onDone: () => void;
};
// Main variables.
//
const STEP_MS = 620;
const ROTATIONS = [-5, 3, -2, 4, -4, 2];

/** A short "developing polaroids" beat while the story is put together. */
export const PrecapBuild = ({ tour, answers, reduced, onDone }: PrecapBuildProps) => {
  const [done, setDone] = useState(0);
  const photos = introPhotos(tour, answers);
  const month = monthName(answers.month);
  const steps = [
    "Reading the tour",
    `Pulling the itinerary, hotels and ${month} prices`,
    "Matching excursions to what you love",
    "Choosing your photos",
    "Putting your story together",
  ];

  useEffect(() => {
    const step = reduced ? 120 : STEP_MS;
    const timers = steps.map((_, index) => window.setTimeout(() => setDone(index + 1), (index + 1) * step));
    timers.push(window.setTimeout(onDone, steps.length * step + (reduced ? 200 : 500)));

    return () => timers.forEach((timer) => window.clearTimeout(timer));
    // The beat runs once per build.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <div className="precap__screen precap__build" role="status" aria-live="polite">
      <h2 className="precap__question">
        {answers.name ? `${answers.name}, building` : "Building"} your {month} trip
      </h2>
      <div className="precap__developing" aria-hidden="true">
        {photos.map((photo, index) => (
          <div
            key={photo}
            className={`precap__polaroid${index < done + 1 ? " is-developed" : ""}`}
            style={{ "--precap-tilt": `${ROTATIONS[index % ROTATIONS.length]}deg` } as React.CSSProperties}
          >
            <div style={{ backgroundImage: `url("${photoUrl(tour, photo, 240, 240)}")` }} />
            <span>{photoCaption(tour, photo).split(",")[0]}</span>
          </div>
        ))}
      </div>
      <ul className="precap__steps">
        {steps.map((step, index) => (
          <li key={step} className={index < done ? "is-done" : index === done ? "is-running" : undefined}>
            <i aria-hidden="true" />
            {step}
          </li>
        ))}
      </ul>
    </div>
  );
};
