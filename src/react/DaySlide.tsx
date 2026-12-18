"use client";

import React from "react";
import { HeartIcon as HeartOutlineIcon } from "@heroicons/react/24/outline";
import { CheckIcon, HeartIcon } from "@heroicons/react/24/solid";
import {
  dayDate,
  excursionPrice,
  extrasNote,
  findExcursion,
  findPlace,
  formatPrice,
  photoCaption,
  photoUrl,
  stayFor,
} from "../compose.ts";
// Types.
//
import type { PrecapAnswers, PrecapDay, PrecapTour } from "../types.ts";
// Properties.
//
type PrecapDaySlideProps = {
  tour: PrecapTour;
  answers: PrecapAnswers;
  day: PrecapDay;
  photoIndex: number;
  selected: string[];
  favourites: number[];
  onPhoto: (index: number) => void;
  onToggleExtra: (id: string, event: React.MouseEvent<HTMLButtonElement>) => void;
  onToggleFavourite: (photo: number) => void;
};
// Functions.
//
const stampLabel = function stampLabel(name: string): string {
  return name.length <= 8 ? name : name.split(" ")[0].slice(0, 8);
};

export const PrecapDaySlide = ({
  tour,
  answers,
  day,
  photoIndex,
  selected,
  favourites,
  onPhoto,
  onToggleExtra,
  onToggleFavourite,
}: PrecapDaySlideProps) => {
  const photo = day.photos[photoIndex] ?? day.photos[0];
  const isFavourite = photo !== undefined && favourites.includes(photo);
  const place = findPlace(tour, day.place);
  const date = dayDate(tour, answers.month, day.start);
  const stay = stayFor(tour, answers, day);
  const label = day.start === day.end ? `Day ${day.start}` : `Days ${day.start}–${day.end}`;
  const optionalDays = new Set(
    tour.itinerary.filter((entry) => entry.excursions.length).flatMap((entry) => [entry.start, entry.end]),
  );
  const sticker = day.excursions.length
    ? ["Optional extras", /free day/i.test(day.title) ? "Or a free day" : "Tick what you'd like"]
    : day.flight
      ? ["Flight day", ""]
      : null;

  return (
    <>
      <div className="precap__daytop">
        <div>
          <div className={`precap__dayname${label.length > 6 ? " precap__dayname--sm" : ""}`}>
            {label}
          </div>
          <div className="precap__daytitle">{day.title}</div>
        </div>
        {place ? (
          <div className="precap__stamp" aria-hidden="true">
            <small>{date ? date.toLocaleDateString("en-GB", { weekday: "short" }) : "Day"}</small>
            <b>{stampLabel(place.name)}</b>
          </div>
        ) : null}
      </div>
      <div className="precap__rail" aria-hidden="true">
        {Array.from({ length: tour.days }, (_, index) => {
          const number = index + 1;
          const state =
            number >= day.start && number <= day.end
              ? "is-now"
              : number < day.start
                ? "is-done"
                : optionalDays.has(number)
                  ? "is-optional"
                  : undefined;
          return <i key={number} className={state} />;
        })}
      </div>
      <div className="precap__raillabel">Dashed days have optional extras</div>
      <div className="precap__spacer" />
      {sticker ? (
        <div className="precap__sticker">
          {sticker[0]}
          {sticker[1] ? <small>{sticker[1]}</small> : null}
        </div>
      ) : null}
      {photo !== undefined ? (
        <div className="precap__caprow">
          <span className="precap__capchip">{photoCaption(tour, photo)}</span>
          <button
            type="button"
            className={`precap__heart${isFavourite ? " is-on" : ""}`}
            aria-pressed={isFavourite}
            aria-label="Save this photo to my postcard"
            onClick={() => onToggleFavourite(photo)}
          >
            {isFavourite ? <HeartIcon aria-hidden="true" /> : <HeartOutlineIcon aria-hidden="true" />}
          </button>
        </div>
      ) : null}
      {day.photos.length > 1 ? (
        <div className="precap__strip">
          {day.photos.map((entry, index) => (
            <button
              key={entry}
              type="button"
              className={`precap__thumb${index === photoIndex ? " is-on" : ""}`}
              aria-label={`Photo ${index + 1}: ${photoCaption(tour, entry)}`}
              aria-current={index === photoIndex}
              style={{ backgroundImage: `url("${photoUrl(tour, entry, 320, 176)}")` }}
              onClick={() => onPhoto(index)}
            />
          ))}
        </div>
      ) : null}
      <div className="precap__glass precap__daytext">
        <p>{day.text}</p>
        {stay || day.meals ? (
          <div className="precap__stay">
            {stay ? (
              <span>
                <b>Stay</b>
                {stay}
              </span>
            ) : null}
            {day.meals ? (
              <span>
                <b>Meals</b>
                {day.meals}
              </span>
            ) : null}
          </div>
        ) : null}
      </div>
      {day.excursions.length ? (
        <>
          <div className="precap__extras">
            {day.excursions.map((id) => {
              const excursion = findExcursion(tour, id);
              if (!excursion) {
                return null;
              }

              const isOn = selected.includes(id);
              const price = formatPrice(excursionPrice(tour, excursion, answers.month));
              const url = photoUrl(tour, excursion.photo, 400, 264);
              return (
                <button
                  key={id}
                  type="button"
                  className={`precap__extra${isOn ? " is-on" : ""}`}
                  aria-pressed={isOn}
                  aria-label={`${excursion.name}, ${price} per person`}
                  style={url ? { backgroundImage: `url("${url}")` } : undefined}
                  onClick={(event) => onToggleExtra(id, event)}
                >
                  <i className="precap__tick" aria-hidden="true">
                    {isOn ? <CheckIcon /> : null}
                  </i>
                  <span>{excursion.name}</span>
                  <b>
                    {price}
                    <small>{isOn ? "Added" : "Add"}</small>
                  </b>
                </button>
              );
            })}
          </div>
          <p className="precap__note" aria-live="polite">
            {extrasNote(tour, answers, selected, day.excursions, "Tick an extra to add it to your estimate.")}
          </p>
        </>
      ) : null}
    </>
  );
};
