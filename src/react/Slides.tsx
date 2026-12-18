"use client";

import React, { useId } from "react";
import { StarIcon } from "@heroicons/react/24/solid";
import {
  headline,
  introPhotos,
  joinList,
  monthFromPrice,
  monthName,
  formatPrice,
  photoCaption,
  photoUrl,
  primaryChoice,
} from "../compose.ts";
// Types.
//
import type { PrecapAnswers, PrecapTour } from "../types.ts";
// Properties.
//
type SlideProps = {
  tour: PrecapTour;
  answers: PrecapAnswers;
};
// Main variables.
//
const POLAROIDS = [
  { left: "1%", top: "0px", tilt: "-6deg", delay: "0.2s" },
  { left: "31%", top: "38px", tilt: "3deg", delay: "0.5s" },
  { left: "60%", top: "6px", tilt: "-3deg", delay: "0.8s" },
];
// Schematic positions for up to six route stops in a 220 × 190 box.
const ROUTE_POINTS: Array<[number, number]> = [
  [30, 112],
  [78, 58],
  [116, 136],
  [152, 66],
  [190, 128],
  [196, 40],
];
// Functions.
//
const shortCaption = function shortCaption(caption: string): string {
  return caption.split(",")[0].slice(0, 22);
};

export const IntroSlide = ({ tour, answers }: SlideProps) => {
  const title = headline(tour, answers);
  const photos = introPhotos(tour, answers).slice(0, 3);

  return (
    <>
      <span className="precap__eyebrow">
        {answers.name ? `${answers.name}'s` : "Your"} {monthName(answers.month)} trip
      </span>
      <h2 className="precap__big">
        {title.lead}
        <em>{title.focus}</em>
        {title.tail}
      </h2>
      <div className="precap__polaroids" aria-hidden="true">
        {photos.map((photo, index) => (
          <div
            key={photo}
            className="precap__polaroid precap__polaroid--drop"
            style={
              {
                "--precap-left": POLAROIDS[index].left,
                "--precap-top": POLAROIDS[index].top,
                "--precap-tilt": POLAROIDS[index].tilt,
                "--precap-delay": POLAROIDS[index].delay,
              } as React.CSSProperties
            }
          >
            <div style={{ backgroundImage: `url("${photoUrl(tour, photo, 260, 260)}")` }} />
            <span>{shortCaption(photoCaption(tour, photo))}</span>
          </div>
        ))}
      </div>
      <div className="precap__spacer" />
      <div className="precap__trio">
        <div>
          <b>{tour.days}</b>
          <span>days</span>
        </div>
        {tour.nights ? (
          <div>
            <b>{tour.nights}</b>
            <span>nights</span>
          </div>
        ) : tour.maxGroup ? (
          <div>
            <b>{tour.maxGroup}</b>
            <span>max group</span>
          </div>
        ) : null}
        <div>
          <b>{formatPrice(monthFromPrice(tour, answers.month))}</b>
          <span>from, per person</span>
        </div>
      </div>
      <p className="precap__hint precap__hint--centre">
        Tap right to explore, left to go back. Hold to pause.
      </p>
    </>
  );
};

export const ReelSlide = ({ tour, photo, seconds }: { tour: PrecapTour; photo: number; seconds: number }) => (
  <>
    <span className="precap__eyebrow">Your trip in {seconds} seconds</span>
    <h2 className="precap__big precap__big--sm">
      The whole trip, <em>on fast-forward.</em>
    </h2>
    <div className="precap__spacer" />
    <div className="precap__caprow">
      <span className="precap__capchip" aria-live="polite">
        {photoCaption(tour, photo)}
      </span>
    </div>
    <p className="precap__cap">A quick cut of this tour’s own photos.</p>
  </>
);

export const RouteSlide = ({ tour }: { tour: PrecapTour }) => {
  const clipPrefix = useId().replace(/:/g, "");
  const stops = tour.places.filter((place) => place.firstDay > 0).slice(0, ROUTE_POINTS.length);
  const main = stops.filter((place) => !place.optional);
  const optional = stops.filter((place) => place.optional);
  const choicePlace = primaryChoice(tour)[0]?.place;
  const highlight = optional.find((place) => place.id === choicePlace) ?? optional[optional.length - 1];
  const points = stops.map((place, index) => ({ place, at: ROUTE_POINTS[index] }));

  return (
    <>
      <span className="precap__eyebrow">The route</span>
      <h2 className="precap__big precap__big--sm">
        {main.length >= 2 ? (
          <>
            {main[0].name} to {main[main.length - 1].name}
            {highlight ? (
              <>
                , with <em>{highlight.name}</em> within reach.
              </>
            ) : (
              "."
            )}
          </>
        ) : (
          <>
            {joinList(stops.slice(0, -1).map((place) => place.name))} and <em>{stops[stops.length - 1]?.name}</em>.
          </>
        )}
      </h2>
      <div className="precap__spacer" />
      <svg
        className="precap__map"
        viewBox="0 0 230 190"
        role="img"
        aria-label={`Route: ${stops.map((place) => place.name).join(", then ")}`}
      >
        <defs>
          {points.map(({ place, at: [x, y] }) => (
            <clipPath key={place.id} id={`${clipPrefix}-${place.id}`}>
              <circle cx={x} cy={y} r="15" />
            </clipPath>
          ))}
        </defs>
        {points.slice(1).map(({ place, at: [x2, y2] }, index) => {
          const [x1, y1] = points[index].at;
          const dashed = place.optional || points[index].place.optional;
          return (
            <path
              key={`${points[index].place.id}-${place.id}`}
              className={`precap__leg${dashed ? " precap__leg--optional" : ""}`}
              style={{ "--precap-delay": `${0.3 + index * 0.5}s` } as React.CSSProperties}
              pathLength={100}
              d={`M${x1} ${y1}Q${(x1 + x2) / 2} ${(y1 + y2) / 2 + (index % 2 ? -26 : 26)} ${x2} ${y2}`}
            />
          );
        })}
        {points.map(({ place, at: [x, y] }, index) => {
          const photo = place.photos[0];
          const below = y > 100;
          return (
            <g
              key={place.id}
              className="precap__pin"
              style={{ "--precap-delay": `${0.2 + index * 0.5}s`, transformOrigin: `${x}px ${y}px` } as React.CSSProperties}
            >
              <circle cx={x} cy={y} r="17.5" className="precap__pin-ring" />
              {photo !== undefined ? (
                <image
                  href={photoUrl(tour, photo, 96, 96) ?? undefined}
                  x={x - 22}
                  y={y - 22}
                  width="44"
                  height="44"
                  preserveAspectRatio="xMidYMid slice"
                  clipPath={`url(#${clipPrefix}-${place.id})`}
                />
              ) : null}
              <text x={x} y={below ? y + 31 : y - 24} textAnchor="middle" className="precap__pin-label">
                {place.name}
              </text>
            </g>
          );
        })}
      </svg>
      <p className="precap__cap precap__cap--centre">
        Schematic, not to scale.
        {optional.length ? ` ${joinList(optional.map((place) => place.name))} ${optional.length > 1 ? "are" : "is"} optional.` : ""}
      </p>
      <div className="precap__spacer" />
    </>
  );
};

export const ReviewSlide = ({ tour }: { tour: PrecapTour }) => {
  const { rating, count, items } = tour.reviews;

  return (
    <>
      <span className="precap__eyebrow">What travellers say</span>
      <h2 className="precap__big precap__big--sm">
        {rating ? (
          <>
            Rated <em>{rating}</em> by Llama travellers.
          </>
        ) : (
          <>
            In <em>their words.</em>
          </>
        )}
      </h2>
      {rating ? (
        <div className="precap__stars" role="img" aria-label={`${rating} out of 5`}>
          {[1, 2, 3, 4, 5].map((star) => (
            <StarIcon key={star} className={star <= Math.round(rating) ? "is-on" : undefined} aria-hidden="true" />
          ))}
        </div>
      ) : null}
      <p className="precap__cap">
        From {count} {count === 1 ? "review" : "reviews"} of trips like this one.
      </p>
      <div className="precap__spacer" />
      {items.slice(0, 2).map((review) => (
        <figure key={`${review.author}-${review.date}`} className="precap__glass precap__quote">
          <blockquote>{review.quote}</blockquote>
          <figcaption>
            {review.author}
            {review.date ? `, ${review.date}` : ""}
            {review.holiday ? ` · ${review.holiday}` : ""}
          </figcaption>
        </figure>
      ))}
      <div className="precap__linkrow">
        <a className="precap__btn precap__btn--ghost" href="/reviews" target="_blank" rel="noopener">
          Read more reviews
        </a>
      </div>
    </>
  );
};
