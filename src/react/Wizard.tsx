"use client";

import React, { useEffect, useId, useRef, useState } from "react";
import { CheckIcon } from "@heroicons/react/24/solid";
import {
  availableMonths,
  excursionPrice,
  findPlace,
  formatPrice,
  joinList,
  monthName,
  photoUrl,
  primaryChoice,
  singleSupplement,
  THEME_LABELS,
  upgradePrice,
} from "../compose.ts";
import { trackPrecap } from "./client.ts";
// Types.
//
import type { PrecapAnswers, PrecapTour, PrecapWho } from "../types.ts";
// Properties.
//
type PrecapWizardProps = {
  tour: PrecapTour;
  answers: PrecapAnswers;
  onChange: (answers: PrecapAnswers) => void;
  onPhoto: (photo: number) => void;
  onDone: () => void;
};

type WizardStep = "month" | "loves" | "choice" | "details";

type PhotoTileProps = {
  tour: PrecapTour;
  photo: number | null;
  title: string;
  subtitle: string;
  pressed: boolean;
  onClick: () => void;
};
// Main variables.
//
const WHO_OPTIONS: Array<[PrecapWho, string]> = [
  ["solo", "Just me"],
  ["couple", "Two of us"],
  ["group", "A group"],
];

const PhotoTile = ({ tour, photo, title, subtitle, pressed, onClick }: PhotoTileProps) => {
  const url = photoUrl(tour, photo, 420, 300);

  return (
    <button
      type="button"
      className={`precap__tile${url ? "" : " precap__tile--plain"}`}
      aria-pressed={pressed}
      style={url ? { backgroundImage: `url("${url}")` } : undefined}
      onClick={onClick}
    >
      <i className="precap__tick" aria-hidden="true">
        {pressed ? <CheckIcon /> : null}
      </i>
      <span className="precap__tile-text">
        {title}
        <small>{subtitle}</small>
      </span>
    </button>
  );
};

export const PrecapWizard = ({ tour, answers, onChange, onPhoto, onDone }: PrecapWizardProps) => {
  const nameId = useId();
  const headingRef = useRef<HTMLHeadingElement | null>(null);
  const [stepIndex, setStepIndex] = useState(0);
  const months = availableMonths(tour);
  const choices = primaryChoice(tour);
  const steps: WizardStep[] = [
    "month",
    ...(tour.themes.length >= 2 ? (["loves"] as const) : []),
    ...(choices.length >= 2 ? (["choice"] as const) : []),
    "details",
  ];
  const step = steps[stepIndex];
  const isLast = stepIndex === steps.length - 1;
  const spansYears = new Set(months.map((month) => month.key.slice(0, 4))).size > 1;
  const choicePlace =
    choices.length && choices.every((choice) => choice.place && choice.place === choices[0].place)
      ? findPlace(tour, choices[0].place)
      : undefined;
  const single = singleSupplement(tour, answers.month);
  const upgrade = tour.upgrades.find((entry) => entry.id === answers.hotels);

  const update = (patch: Partial<PrecapAnswers>) => onChange({ ...answers, ...patch });

  const next = () => {
    trackPrecap("wizard_step", tour.code, { step, index: stepIndex + 1 });
    if (isLast) {
      onDone();
    } else {
      setStepIndex(stepIndex + 1);
    }
  };

  const title: Record<WizardStep, string> = {
    month: "When would you like to go?",
    loves: "What would you love most?",
    choice: choicePlace ? `${choicePlace.name}?` : "One big choice",
    details: "Last bits",
  };

  // Move focus to the new question so screen readers announce it.
  useEffect(() => {
    if (stepIndex > 0) {
      headingRef.current?.focus();
    }
  }, [stepIndex]);

  return (
    <div className="precap__screen precap__wizard">
      <div className="precap__wizard-head">
        <span className="precap__eyebrow">
          Get inspired · {stepIndex + 1} of {steps.length}
        </span>
        <span className="precap__dots" aria-hidden="true">
          {steps.map((entry, index) => (
            <i key={entry} className={index <= stepIndex ? "is-on" : undefined} />
          ))}
        </span>
      </div>
      <div className="precap__wizard-body">
        <h2 ref={headingRef} className="precap__question" tabIndex={-1}>
          {title[step]}
        </h2>

        {step === "month" ? (
          <>
            <div className="precap__months">
              {months.map((month) => (
                <button
                  key={month.key}
                  type="button"
                  className="precap__option precap__option--month"
                  aria-pressed={answers.month === month.key}
                  onClick={() => update({ month: month.key })}
                >
                  <b>{monthName(month.key).slice(0, spansYears ? 3 : undefined)}</b>
                  {spansYears ? <em>{month.key.slice(0, 4)}</em> : null}
                  <span>from {formatPrice(month.from)}</span>
                </button>
              ))}
            </div>
            <p className="precap__hint">
              Prices are per person and include flights from the UK.
            </p>
          </>
        ) : null}

        {step === "loves" ? (
          <>
            <div className="precap__tiles">
              {tour.themes.map((theme) => (
                <PhotoTile
                  key={theme.id}
                  tour={tour}
                  photo={theme.photo}
                  title={THEME_LABELS[theme.id].label}
                  subtitle={theme.examples.length ? joinList(theme.examples) : THEME_LABELS[theme.id].fallback}
                  pressed={answers.loves.includes(theme.id)}
                  onClick={() => {
                    const isOn = answers.loves.includes(theme.id);
                    update({
                      loves: isOn ? answers.loves.filter((entry) => entry !== theme.id) : [...answers.loves, theme.id],
                    });
                    if (!isOn && theme.photo !== null) {
                      onPhoto(theme.photo);
                    }
                  }}
                />
              ))}
            </div>
            <p className="precap__hint">Pick as many as you like. We’ll suggest matching extras.</p>
          </>
        ) : null}

        {step === "choice" ? (
          <>
            <div className="precap__tiles">
              {choices.map((choice) => (
                <PhotoTile
                  key={choice.id}
                  tour={tour}
                  photo={choice.photo}
                  title={choice.name}
                  subtitle={`Excursion from ${formatPrice(excursionPrice(tour, choice, answers.month))}`}
                  pressed={answers.choice === choice.id}
                  onClick={() => {
                    update({ choice: choice.id });
                    if (choice.photo !== null) {
                      onPhoto(choice.photo);
                    }
                  }}
                />
              ))}
              <PhotoTile
                tour={tour}
                photo={null}
                title="Not sure yet"
                subtitle="Leave it open"
                pressed={answers.choice === "none"}
                onClick={() => update({ choice: "none" })}
              />
            </div>
            <p className="precap__hint">
              These are optional excursions, priced separately. You’d pick one of them.
            </p>
          </>
        ) : null}

        {step === "details" ? (
          <div className="precap__details">
            {tour.upgrades.length ? (
              <fieldset className="precap__group">
                <legend>Hotels</legend>
                <div className="precap__row">
                  <button
                    type="button"
                    className="precap__option precap__option--pill"
                    aria-pressed={answers.hotels === "standard"}
                    onClick={() => update({ hotels: "standard" })}
                  >
                    Standard, included
                  </button>
                  {tour.upgrades.map((entry) => (
                    <button
                      key={entry.id}
                      type="button"
                      className="precap__option precap__option--pill"
                      aria-pressed={answers.hotels === entry.id}
                      onClick={() => update({ hotels: entry.id })}
                    >
                      {tour.upgrades.length > 1 ? entry.name : "Upgrade"}, +
                      {formatPrice(upgradePrice(tour, entry.id, answers.month))}
                    </button>
                  ))}
                </div>
              </fieldset>
            ) : null}
            <fieldset className="precap__group">
              <legend>Who’s coming?</legend>
              <div className="precap__row">
                {WHO_OPTIONS.map(([id, label]) => (
                  <button
                    key={id}
                    type="button"
                    className="precap__option precap__option--pill"
                    aria-pressed={answers.who === id}
                    onClick={() => update({ who: id })}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </fieldset>
            <div className="precap__field">
              <label htmlFor={nameId}>First name (optional, for your postcard)</label>
              <input
                id={nameId}
                type="text"
                maxLength={24}
                autoComplete="given-name"
                value={answers.name}
                onChange={(event) => update({ name: event.target.value })}
              />
            </div>
            <p className="precap__hint">
              {upgrade ? `${upgrade.detail || `Upgrade to ${joinList(upgrade.hotels)}.`} ` : ""}
              {answers.who === "solo" && single
                ? `Travelling solo adds a single supplement, from ${formatPrice(single)} in ${monthName(answers.month)}.`
                : ""}
              {!upgrade && !(answers.who === "solo" && single) && tour.maxGroup
                ? `Small groups of up to ${tour.maxGroup}.`
                : ""}
            </p>
          </div>
        ) : null}
      </div>
      <div className="precap__wizard-foot">
        <button
          type="button"
          className={`precap__btn precap__btn--ghost${stepIndex ? "" : " precap__btn--hidden"}`}
          disabled={!stepIndex}
          onClick={() => setStepIndex(Math.max(0, stepIndex - 1))}
        >
          Back
        </button>
        <button
          type="button"
          className="precap__btn precap__btn--main"
          disabled={(step === "loves" && !answers.loves.length) || (step === "month" && !answers.month)}
          onClick={next}
        >
          {isLast ? "Build my story" : "Next"}
        </button>
      </div>
    </div>
  );
};
