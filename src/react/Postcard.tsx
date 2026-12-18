import React from "react";
import { estimatePrice, formatPrice, headline, monthName, photoCaption, photoUrl } from "../compose.ts";
// Types.
//
import type { PrecapAnswers, PrecapTour } from "../types.ts";
// Properties.
//
type PrecapPostcardProps = {
  tour: PrecapTour;
  answers: PrecapAnswers;
  selected: string[];
  favourites: number[];
  /** The operator's name, printed in the corner. */
  operator?: string;
  /** Smaller type, for the email preview. */
  compact?: boolean;
};
// Functions.
//
/** "Dear Tom, August on <tour>: history and big landscapes. Wish you were here!" */
export const postcardLine = function postcardLine(tour: PrecapTour, answers: PrecapAnswers): string {
  const title = headline(tour, answers);
  return `Dear ${answers.name.trim() || "me"}, ${monthName(answers.month)} on ${tour.name}: ${title.focus}. Wish you were here!`;
};

/** The visitor's trip as a postcard: their hearted photos (or the tour's
 * hero photos), a stamp and a line written to themselves. */
export const PrecapPostcard = ({ tour, answers, selected, favourites, operator, compact = false }: PrecapPostcardProps) => {
  const photos = (favourites.length ? favourites : tour.heroPhotos).slice(0, 4);
  const month = monthName(answers.month);
  const price = estimatePrice(tour, answers, selected);

  return (
    <div className={`precap__postcard${compact ? " precap__postcard--compact" : ""}`}>
      <div className={`precap__postcard-photos${photos.length >= 3 ? " precap__postcard-photos--grid" : ""}`}>
        {photos.map((photo) => (
          <div
            key={photo}
            style={{ backgroundImage: `url("${photoUrl(tour, photo, 240, 180)}")` }}
            role="img"
            aria-label={photoCaption(tour, photo)}
          />
        ))}
      </div>
      <div className="precap__postcard-text">
        <div className="precap__postcard-stamp" aria-hidden="true">
          {month.slice(0, 3)}
          <br />
          {answers.month.slice(0, 4)}
        </div>
        <p>{postcardLine(tour, answers)}</p>
        {price.total ? <b className="precap__postcard-price">From {formatPrice(price.total)} pp</b> : null}
      </div>
      <small className="precap__postcard-from">
        {[operator, tour.name].filter(Boolean).join(" · ")}
      </small>
    </div>
  );
};
