"use client";

import React, { useId, useState } from "react";
import {
  departuresInMonth,
  estimatePrice,
  excursionPrice,
  findExcursion,
  formatPrice,
  monthLabel,
  monthName,
  photoCaption,
  singleSupplement,
} from "../compose.ts";
import { trackPrecap } from "./client.ts";
import { usePrecapIntegrations } from "./context.ts";
import { PrecapPostcard } from "./Postcard.tsx";
import { FINISH_CHALLENGE, PrecapFriendsForm } from "./Share.tsx";
// Types.
//
import type { PrecapAnswers, PrecapTour } from "../types.ts";
import type { PrecapSavedTrip } from "./integrations.ts";
import type { ShareDraft, ShareView, useShareLink } from "./Share.tsx";
// Properties.
//
type PrecapFinishProps = {
  tour: PrecapTour;
  answers: PrecapAnswers;
  selected: string[];
  favourites: number[];
  isShared: boolean;
  shareLink: ReturnType<typeof useShareLink>;
  onOpenShare: (view: ShareView | null, draft?: ShareDraft | null) => void;
  onRestart: () => void;
  onClose: () => void;
};

type SaveState = "idle" | "sending" | "sent" | "stored" | "error";
// Main variables.
//
const CHALLENGE_ID = "precap-save";
const MAX_DEPARTURES = 4;
// Functions.
//
const formatDay = function formatDay(iso: string, withYear: boolean): string {
  const [year, month, day] = iso.split("-").map(Number);
  const date = new Date(year, month - 1, day);
  const weekday = date.toLocaleDateString("en-GB", { weekday: "short" });
  const monthShort = date.toLocaleDateString("en-GB", { month: "short" });
  return `${weekday} ${day} ${monthShort}${withYear ? ` ${year}` : ""}`;
};

export const PrecapFinish = ({
  tour,
  answers,
  selected,
  favourites,
  isShared,
  shareLink,
  onOpenShare,
  onRestart,
  onClose,
}: PrecapFinishProps) => {
  const { saveTrip, challenge, booking, pageUrl, share, operator } = usePrecapIntegrations();
  const emailId = useId();
  const consentId = useId();
  const [email, setEmail] = useState("");
  const [consent, setConsent] = useState(false);
  const [saveState, setSaveState] = useState<SaveState>("idle");
  const [copyLabel, setCopyLabel] = useState("Copy my summary");
  // Inside an iframe the page's own origin is not the tour page's.
  const tourPage = pageUrl || `${window.location.origin}${tour.path}`;
  const price = estimatePrice(tour, answers, selected);
  const month = monthName(answers.month);
  const upgrade = tour.upgrades.find((entry) => entry.id === answers.hotels);
  const extras = selected
    .map((id) => findExcursion(tour, id))
    .filter((excursion): excursion is NonNullable<typeof excursion> => Boolean(excursion));
  const departures = departuresInMonth(tour, answers.month).slice(0, MAX_DEPARTURES);
  const single = singleSupplement(tour, answers.month);
  const summary = [
    `My ${monthLabel(answers.month)} trip: ${tour.name}`,
    `Estimate from ${formatPrice(price.total)} per person, flights from the UK included`,
    `Hotels: ${upgrade ? upgrade.name : "Standard, included"}`,
    `Extras: ${extras.map((excursion) => excursion.name).join(", ") || "none yet"}`,
    tourPage,
  ].join("\n");

  const sectionId = booking?.sectionId;
  const bookingHref = sectionId ? `${tourPage}#${sectionId}` : tourPage;
  const isChallenged = Boolean(saveTrip && challenge?.enabled);

  // On the tour page itself, close and scroll; anywhere else, follow the link.
  const goToDates = (event: React.MouseEvent<HTMLAnchorElement>) => {
    trackPrecap("see_dates", tour.code, { month: answers.month });
    if (booking?.onSeeDates) {
      event.preventDefault();
      booking.onSeeDates(answers.month);
      return;
    }

    const section = sectionId ? document.getElementById(sectionId) : null;
    if (!section) {
      return;
    }

    event.preventDefault();
    onClose();
    window.requestAnimationFrame(() => section.scrollIntoView({ behavior: "smooth", block: "start" }));
  };

  const copySummary = async () => {
    try {
      await navigator.clipboard.writeText(summary);
      setCopyLabel("Copied");
    } catch {
      setCopyLabel("Copy isn't allowed here");
    }
  };

  const save = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const trip: PrecapSavedTrip = {
      email: email.trim(),
      first_name: answers.name.trim(),
      marketing_consent: consent ? "yes" : "no",
      tour: tour.name,
      tour_code: tour.code,
      page: tourPage,
      month: monthLabel(answers.month),
      hotels: upgrade ? upgrade.name : "Standard, included",
      travellers: answers.who,
      extras: extras.map((excursion) => excursion.name).join(", "),
      favourite_photos: favourites.map((photo) => photoCaption(tour, photo)).join("; "),
      estimate_per_person: formatPrice(price.total),
      estimate_value: price.total,
    };

    if (!saveTrip) {
      setSaveState("stored");
      trackPrecap("save", tour.code, { destination: "device" });
      return;
    }

    if (isChallenged && !challenge?.getToken(CHALLENGE_ID)) {
      setSaveState("error");
      return;
    }

    setSaveState("sending");
    const ok = await saveTrip(trip, CHALLENGE_ID).catch(() => false);
    if (isChallenged) {
      challenge?.reset(CHALLENGE_ID);
    }

    if (!ok) {
      setSaveState("error");
      return;
    }

    setSaveState("sent");
    trackPrecap("save", tour.code, { destination: "host" });
  };

  return (
    <div className="precap__finish">
      <span className="precap__eyebrow">
        {isShared && answers.name.trim() ? `${answers.name.trim()}'s postcard from the future` : "Your postcard from the future"}
      </span>
      <PrecapPostcard tour={tour} answers={answers} selected={selected} favourites={favourites} operator={operator} />
      <p className="precap__cap">
        {isShared
          ? "Photos picked for this postcard."
          : favourites.length
            ? "Your hearted photos are on the postcard."
            : "Tap the heart on photos you love and they'll appear here."}
      </p>

      {share ? (
        <PrecapFriendsForm
          tour={tour}
          answers={answers}
          selected={selected}
          favourites={favourites}
          shareLink={shareLink}
          challengeId={FINISH_CHALLENGE}
          onDone={(draft) => onOpenShare("preview", draft)}
        />
      ) : null}

      <dl className="precap__summary">
        <dt>When</dt>
        <dd>{monthLabel(answers.month)} departure</dd>
        <dt>Hotels</dt>
        <dd>{upgrade ? upgrade.name : "Standard, included"}</dd>
        {tour.maxGroup ? (
          <>
            <dt>Group</dt>
            <dd>Small group, up to {tour.maxGroup}</dd>
          </>
        ) : null}
      </dl>

      <div className="precap__estimate">
        <div>
          <span>Holiday with flights, {month}</span>
          <b>{formatPrice(price.base)}</b>
        </div>
        {price.upgrade ? (
          <div>
            <span>Hotel upgrade</span>
            <b>+{formatPrice(price.upgrade)}</b>
          </div>
        ) : null}
        {price.single ? (
          <div>
            <span>Single supplement</span>
            <b>+{formatPrice(price.single)}</b>
          </div>
        ) : null}
        {extras.map((excursion) => (
          <div key={excursion.id}>
            <span>{excursion.name}</span>
            <b>+{formatPrice(excursionPrice(tour, excursion, answers.month))}</b>
          </div>
        ))}
        <div className="precap__estimate-total">
          <span>Estimate per person</span>
          <span>{formatPrice(price.total)}</span>
        </div>
      </div>
      <p className="precap__cap">
        An estimate from the “from” prices on this page, not a quote.
        {tour.offer ? ` ${tour.offer}.` : ""}
        {answers.who !== "solo" && single ? ` Travelling solo adds from ${formatPrice(single)}.` : ""}
      </p>

      <div className="precap__label">Departures in {monthLabel(answers.month)}</div>
      {departures.map((departure, index) => (
        <div
          key={departure.start}
          className={`precap__departure${index === 0 ? " precap__departure--first" : ""}`}
        >
          <div>
            <b>
              {formatDay(departure.start, false)} to {formatDay(departure.end, true)}
            </b>
            <small>
              from {formatPrice(departure.price)}
              {departure.was ? ` (was ${formatPrice(departure.was)})` : ""}
              {departure.offer ? ` · ${departure.offer}` : ""}
            </small>
          </div>
          {departure.status ? (
            <span className="precap__badge">{departure.status}</span>
          ) : index === 0 ? (
            <span className="precap__badge">Next</span>
          ) : null}
        </div>
      ))}

      <form className="precap__save" onSubmit={save}>
        {saveState === "sent" || saveState === "stored" ? (
          <p className="precap__ok" role="status">
            {saveState === "sent"
              ? `Saved. We'll email ${email.trim()} your postcard and a link back to this trip.`
              : "Your choices are kept on this device. Emailing trips isn't switched on yet, so nothing was sent."}
          </p>
        ) : (
          <>
            <label className="precap__visually-hidden" htmlFor={emailId}>
              Your email address
            </label>
            <div className="precap__save-row">
              <input
                id={emailId}
                type="email"
                required
                autoComplete="email"
                placeholder="Email me this postcard"
                value={email}
                onChange={(event) => setEmail(event.target.value)}
              />
              <button type="submit" className="precap__btn" disabled={saveState === "sending"}>
                {saveState === "sending" ? "Saving…" : "Save"}
              </button>
            </div>
            <label className="precap__consent" htmlFor={consentId}>
              <input
                id={consentId}
                type="checkbox"
                checked={consent}
                onChange={(event) => setConsent(event.target.checked)}
              />
              Also send me occasional trip ideas. Optional.
            </label>
            {isChallenged ? challenge?.render({ id: CHALLENGE_ID, action: "precap_save" }) : null}
            {saveState === "error" ? (
              <p className="precap__error" role="alert">
                That didn’t save. Please try again, or call {tour.contact.phone}.
              </p>
            ) : null}
          </>
        )}
      </form>

      <div className="precap__label">What next?</div>
      <div className="precap__linkrow">
        {saveTrip ? (
          <button type="button" className="precap__btn precap__btn--ghost" onClick={() => onOpenShare("quote")}>
            Get a quote
          </button>
        ) : (
          <button type="button" className="precap__btn precap__btn--ghost" onClick={copySummary}>
            {copyLabel}
          </button>
        )}
        <a className="precap__btn" href={bookingHref} target={pageUrl ? "_top" : undefined} onClick={goToDates}>
          See dates and book
        </a>
      </div>
      {isShared ? (
        <div className="precap__linkrow">
          <button type="button" className="precap__btn precap__btn--ghost precap__btn--block" onClick={onRestart}>
            Plan my own trip
          </button>
        </div>
      ) : null}
      <div className="precap__social">
        {tour.social.map((link) => (
          <a key={link.url} href={link.url} target="_blank" rel="noopener">
            {link.label}
          </a>
        ))}
      </div>
    </div>
  );
};
