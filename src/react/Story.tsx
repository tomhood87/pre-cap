"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  ArrowPathIcon,
  ChatBubbleOvalLeftIcon,
  ChevronLeftIcon,
  ChevronRightIcon,
  PauseIcon,
  PlayIcon,
  ShareIcon,
  SpeakerWaveIcon,
  SpeakerXMarkIcon,
} from "@heroicons/react/24/outline";
import { estimatePrice, excursionPrice, findExcursion, formatPrice } from "../compose.ts";
import { trackPrecap } from "./client.ts";
import { usePrecapIntegrations } from "./context.ts";
// Types.
//
import type { PrecapAnswers, PrecapSlide, PrecapTour } from "../types.ts";
import type { PrecapBackdropState } from "./Overlay.tsx";
import type { ShareDraft, ShareView, useShareLink } from "./Share.tsx";
// Components.
//
import { PrecapDaySlide } from "./DaySlide.tsx";
import { PrecapFinish } from "./Finish.tsx";
import { IntroSlide, ReelSlide, ReviewSlide, RouteSlide } from "./Slides.tsx";
// Properties.
//
type PrecapStoryProps = {
  tour: PrecapTour;
  answers: PrecapAnswers;
  slides: PrecapSlide[];
  selected: string[];
  favourites: number[];
  reduced: boolean;
  isChatOpen: boolean;
  isSoundOn: boolean;
  onBackdrop: (backdrop: PrecapBackdropState) => void;
  onToggleExtra: (id: string) => void;
  onToggleFavourite: (photo: number) => void;
  onToggleSound: () => void;
  onMood: (semitones: number) => void;
  onOpenChat: () => void;
  /** A friend is playing someone else's trip. */
  isShared: boolean;
  shareLink: ReturnType<typeof useShareLink>;
  onOpenShare: (view: ShareView | null, draft?: ShareDraft | null) => void;
  onRestart: () => void;
  onClose: () => void;
};

type FlyText = { id: number; text: string; x: number; y: number };
// Main variables.
//
// A press shorter than this is a tap (move); longer is a hold (pause).
const TAP_MS = 260;
const DAY_PHOTO_SECONDS = 4.6;
const REEL_PHOTO_SECONDS = 2.6;
// Chord roots per place, in semitones above the base tone.
const PLACE_MOODS = [0, 5, 7, 9, 4, 2];
// Shared so a slide without photos keeps a stable dependency for the effects.
const NO_PHOTOS: number[] = [];
// Functions.
//
const slidePhotos = function slidePhotos(tour: PrecapTour, slide: PrecapSlide | undefined): number[] {
  if (slide?.kind === "day") {
    return tour.itinerary[slide.day]?.photos ?? NO_PHOTOS;
  }

  return slide?.kind === "reel" ? slide.photos : NO_PHOTOS;
};

const slideMood = function slideMood(tour: PrecapTour, slide: PrecapSlide | undefined): number {
  if (slide?.kind === "reel") {
    return 2;
  }

  if (slide?.kind === "route") {
    return 3;
  }

  if (slide?.kind === "day") {
    const place = tour.itinerary[slide.day]?.place;
    const index = tour.places.findIndex((entry) => entry.id === place);
    return PLACE_MOODS[Math.max(0, index) % PLACE_MOODS.length];
  }

  return 0;
};

const isTypingTarget = function isTypingTarget(element: Element | null): boolean {
  return Boolean(element?.matches("input, textarea, select, [contenteditable='true']"));
};

export const PrecapStory = ({
  tour,
  answers,
  slides,
  selected,
  favourites,
  reduced,
  isChatOpen,
  isSoundOn,
  onBackdrop,
  onToggleExtra,
  onToggleFavourite,
  onToggleSound,
  onMood,
  onOpenChat,
  isShared,
  shareLink,
  onOpenShare,
  onRestart,
  onClose,
}: PrecapStoryProps) => {
  const { share } = usePrecapIntegrations();
  // Main variables.
  //
  const rootRef = useRef<HTMLDivElement | null>(null);
  const fillRef = useRef<HTMLElement | null>(null);
  const elapsed = useRef(0);
  const photoElapsed = useRef(0);
  const pressStart = useRef(0);
  const flyCounter = useRef(0);
  const [index, setIndex] = useState(0);
  const [photoIndex, setPhotoIndex] = useState(0);
  const [isPaused, setIsPaused] = useState(reduced);
  const [isHeld, setIsHeld] = useState(false);
  const [isBumped, setIsBumped] = useState(false);
  const [fly, setFly] = useState<FlyText | null>(null);
  // Computed variables.
  //
  const slide = slides[index];
  const photos = slidePhotos(tour, slide);
  const price = estimatePrice(tour, answers, selected);
  const isLast = index === slides.length - 1;
  // Functions.
  //
  const go = useCallback(
    (next: number) => {
      const clamped = Math.max(0, Math.min(slides.length - 1, next));
      elapsed.current = 0;
      photoElapsed.current = 0;
      setIndex(clamped);
      setPhotoIndex(0);
    },
    [slides.length],
  );

  const toggleExtra = (id: string, event: React.MouseEvent<HTMLButtonElement>) => {
    const excursion = findExcursion(tour, id);
    const adding = !selected.includes(id);
    const rect = rootRef.current?.getBoundingClientRect();

    onToggleExtra(id);
    // Give the visitor time on this slide after a choice.
    elapsed.current = 0;
    setIsBumped(true);
    window.setTimeout(() => setIsBumped(false), 200);

    if (excursion && rect) {
      flyCounter.current += 1;
      setFly({
        id: flyCounter.current,
        text: `${adding ? "+" : "−"}${formatPrice(excursionPrice(tour, excursion, answers.month))}`,
        x: event.clientX - rect.left - 24,
        y: event.clientY - rect.top - 30,
      });
    }
  };

  const pressHandlers = (direction: -1 | 1) => ({
    onPointerDown: () => {
      pressStart.current = performance.now();
      setIsHeld(true);
    },
    onPointerUp: () => {
      setIsHeld(false);
      if (pressStart.current && performance.now() - pressStart.current < TAP_MS) {
        go(index + direction);
      }
      pressStart.current = 0;
    },
    onPointerLeave: () => {
      setIsHeld(false);
      pressStart.current = 0;
    },
    onPointerCancel: () => {
      setIsHeld(false);
      pressStart.current = 0;
    },
  });
  // Effects.
  //
  // The backdrop follows the slide, and the photo within it.
  useEffect(() => {
    if (!slide) {
      return;
    }

    if (slide.kind === "day" || slide.kind === "reel") {
      const photo = photos[photoIndex] ?? photos[0] ?? tour.heroPhotos[0] ?? null;
      onBackdrop({ photo, tone: "soft" });
    } else {
      onBackdrop({ photo: slide.photo, tone: slide.kind === "finish" ? "dim" : "soft" });
    }
  }, [slide, photos, photoIndex, tour.heroPhotos, onBackdrop]);

  useEffect(() => {
    if (isSoundOn) {
      onMood(slideMood(tour, slide));
    }
  }, [isSoundOn, slide, tour, onMood]);

  useEffect(() => {
    if (!slide) {
      return;
    }

    trackPrecap(slide.kind === "finish" ? "finish" : "slide_view", tour.code, {
      slide: slide.kind,
      day: slide.kind === "day" ? tour.itinerary[slide.day]?.start : undefined,
      position: index + 1,
    });
  }, [slide, index, tour]);

  // Auto-advance, with the active progress bar drawn straight to the DOM so
  // the story does not re-render every frame.
  useEffect(() => {
    if (reduced || isPaused || isHeld || isChatOpen || !slide?.duration || isLast) {
      return;
    }

    let last = performance.now();
    let frame = 0;
    const interval = slide.kind === "reel" ? REEL_PHOTO_SECONDS : DAY_PHOTO_SECONDS;
    const tick = (now: number) => {
      const step = Math.min(0.05, (now - last) / 1000);
      last = now;

      if (!isTypingTarget(document.activeElement)) {
        elapsed.current += step;
        if (fillRef.current) {
          fillRef.current.style.width = `${Math.min(100, (elapsed.current / slide.duration) * 100)}%`;
        }

        if (elapsed.current >= slide.duration) {
          go(index + 1);
          return;
        }

        if (photos.length > 1) {
          photoElapsed.current += step;
          if (photoElapsed.current >= interval) {
            photoElapsed.current = 0;
            setPhotoIndex((current) => (current + 1) % photos.length);
          }
        }
      }

      frame = window.requestAnimationFrame(tick);
    };

    frame = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(frame);
  }, [reduced, isPaused, isHeld, isChatOpen, slide, isLast, index, photos.length, go]);

  useEffect(() => {
    const handleKey = (event: KeyboardEvent) => {
      if (isChatOpen || isTypingTarget(document.activeElement)) {
        return;
      }

      if (event.key === "ArrowRight") {
        event.preventDefault();
        go(index + 1);
      } else if (event.key === "ArrowLeft") {
        event.preventDefault();
        go(index - 1);
      } else if (event.key === " " && !reduced && !document.activeElement?.matches("button, a")) {
        event.preventDefault();
        setIsPaused((paused) => !paused);
      }
    };

    document.addEventListener("keydown", handleKey);
    return () => document.removeEventListener("keydown", handleKey);
  }, [go, index, isChatOpen, reduced]);

  useEffect(() => {
    if (!fly) {
      return;
    }

    const timer = window.setTimeout(() => setFly(null), 1000);
    return () => window.clearTimeout(timer);
  }, [fly]);

  if (!slide) {
    return null;
  }

  return (
    <div ref={rootRef} className="precap__screen precap__story">
      <div className="precap__bars" aria-hidden="true">
        {slides.map((entry, position) => (
          <i key={`${entry.kind}-${position}`}>
            <b
              ref={position === index ? fillRef : undefined}
              style={position === index ? undefined : { width: position < index ? "100%" : "0%" }}
            />
          </i>
        ))}
      </div>
      <div className="precap__topbar">
        <span className="precap__who">{answers.name ? `${answers.name}'s trip` : "Your trip"}</span>
        <span className={`precap__total${isBumped ? " is-bumped" : ""}`} aria-live="polite">
          From {formatPrice(price.total)} pp
        </span>
        {!reduced && !isLast ? (
          <button
            type="button"
            className="precap__chip"
            aria-pressed={isPaused}
            aria-label={isPaused ? "Play the story" : "Pause the story"}
            onClick={() => setIsPaused(!isPaused)}
          >
            {isPaused ? <PlayIcon aria-hidden="true" /> : <PauseIcon aria-hidden="true" />}
          </button>
        ) : null}
        <button
          type="button"
          className="precap__chip"
          aria-pressed={isSoundOn}
          aria-label={isSoundOn ? "Turn the tones off" : "Turn generated tones on"}
          onClick={onToggleSound}
        >
          {isSoundOn ? <SpeakerWaveIcon aria-hidden="true" /> : <SpeakerXMarkIcon aria-hidden="true" />}
        </button>
        <button type="button" className="precap__chip" aria-label="Start again" onClick={onRestart}>
          <ArrowPathIcon aria-hidden="true" />
        </button>
      </div>

      {!isLast ? (
        <>
          <div className="precap__tap precap__tap--prev" aria-hidden="true" {...pressHandlers(-1)} />
          <div className="precap__tap precap__tap--next" aria-hidden="true" {...pressHandlers(1)} />
        </>
      ) : null}

      <div
        key={index}
        className={`precap__slide precap__slide--${slide.kind}`}
        aria-roledescription="slide"
        aria-label={`${index + 1} of ${slides.length}`}
      >
        {slide.kind === "intro" ? <IntroSlide tour={tour} answers={answers} /> : null}
        {slide.kind === "reel" ? (
          <ReelSlide tour={tour} photo={photos[photoIndex] ?? photos[0]} seconds={slide.duration} />
        ) : null}
        {slide.kind === "route" ? <RouteSlide tour={tour} /> : null}
        {slide.kind === "day" && tour.itinerary[slide.day] ? (
          <PrecapDaySlide
            tour={tour}
            answers={answers}
            day={tour.itinerary[slide.day]}
            photoIndex={photoIndex}
            selected={selected}
            favourites={favourites}
            onPhoto={(next) => {
              photoElapsed.current = 0;
              setPhotoIndex(next);
            }}
            onToggleExtra={toggleExtra}
            onToggleFavourite={onToggleFavourite}
          />
        ) : null}
        {slide.kind === "review" ? <ReviewSlide tour={tour} /> : null}
        {slide.kind === "finish" ? (
          <PrecapFinish
            tour={tour}
            answers={answers}
            selected={selected}
            favourites={favourites}
            isShared={isShared}
            shareLink={shareLink}
            onOpenShare={onOpenShare}
            onRestart={onRestart}
            onClose={onClose}
          />
        ) : null}
      </div>

      {fly ? (
        <span key={fly.id} className="precap__fly" style={{ left: fly.x, top: fly.y }} aria-hidden="true">
          {fly.text}
        </span>
      ) : null}

      <div className="precap__askbar">
        <button type="button" className="precap__btn precap__btn--ghost precap__btn--grow" onClick={onOpenChat}>
          <ChatBubbleOvalLeftIcon aria-hidden="true" />
          {share ? "Ask" : "Ask about this tour"}
        </button>
        {share ? (
          <button
            type="button"
            className="precap__btn precap__btn--share precap__btn--grow"
            onClick={() => onOpenShare("menu")}
          >
            <ShareIcon aria-hidden="true" />
            Share
          </button>
        ) : null}
        <button
          type="button"
          className="precap__btn precap__btn--ghost precap__btn--icon"
          aria-label="Previous slide"
          disabled={index === 0}
          onClick={() => go(index - 1)}
        >
          <ChevronLeftIcon aria-hidden="true" />
        </button>
        <button
          type="button"
          className="precap__btn precap__btn--icon"
          aria-label="Next slide"
          disabled={isLast}
          onClick={() => go(index + 1)}
        >
          <ChevronRightIcon aria-hidden="true" />
        </button>
      </div>
    </div>
  );
};
