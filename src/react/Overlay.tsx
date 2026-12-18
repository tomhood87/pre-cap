"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { XMarkIcon } from "@heroicons/react/24/outline";
import {
  composeStory,
  defaultExtras,
  photoUrl,
  reconcileAnswers,
  toggleExtra,
} from "../compose.ts";
import {
  prefersReducedMotion,
  readStored,
  tourStorageKey,
  trackPrecap,
  writeStored,
} from "./client.ts";
import { usePrecapTones } from "./useTones.ts";
// Types.
//
import type { PrecapAnswers, PrecapSlide, PrecapTour } from "../types.ts";
// Components.
//
import { PrecapBuild } from "./Build.tsx";
import { PrecapChat } from "./Chat.tsx";
import { PrecapStory } from "./Story.tsx";
import { PrecapWizard } from "./Wizard.tsx";
// Properties.
//
type PrecapOverlayProps = {
  tour: PrecapTour;
  onClose: () => void;
};

type PrecapScreen = "wizard" | "build" | "story";

export type BackdropTone = "dim" | "soft";

export type PrecapBackdropState = {
  photo: number | null;
  tone: BackdropTone;
};

type StoredPrecapState = {
  answers?: Partial<PrecapAnswers>;
  favourites?: number[];
};
// Main variables.
//
const FOCUSABLE =
  'a[href], button:not([disabled]), input:not([disabled]), textarea:not([disabled]), select:not([disabled]), [tabindex]:not([tabindex="-1"])';
// The wizard's backdrop drifts through the tour's hero photos.
const WIZARD_BACKDROP_SECONDS = 6;

const PrecapBackdrop = ({
  tour,
  photo,
  tone,
  reduced,
}: PrecapBackdropState & { tour: PrecapTour; reduced: boolean }) => {
  const [layers, setLayers] = useState<Array<{ id: number; photo: number }>>([]);
  const counter = useRef(0);

  // Each new photo fades in over the last; only the last two are kept.
  useEffect(() => {
    if (photo === null) {
      return;
    }

    setLayers((previous) =>
      previous.at(-1)?.photo === photo ? previous : [...previous.slice(-1), { id: (counter.current += 1), photo }],
    );
  }, [photo]);

  return (
    <div className={`precap__backdrop precap__backdrop--${tone}`} aria-hidden="true">
      {layers.map((layer) => (
        <div
          key={layer.id}
          className={`precap__photo${reduced ? "" : " precap__photo--zoom"}`}
          style={{ backgroundImage: `url("${photoUrl(tour, layer.photo, 900, 1400)}")` }}
        />
      ))}
      <div className="precap__scrim" />
    </div>
  );
};

const PrecapOverlay = ({ tour, onClose }: PrecapOverlayProps) => {
  const storageKey = tourStorageKey(tour.slug);
  const tones = usePrecapTones();
  // Main variables.
  //
  const dialogRef = useRef<HTMLDivElement | null>(null);
  const [isReduced] = useState(prefersReducedMotion);
  const [screen, setScreen] = useState<PrecapScreen>("wizard");
  const [answers, setAnswers] = useState<PrecapAnswers>(() =>
    reconcileAnswers(tour, readStored<StoredPrecapState>(storageKey)?.answers),
  );
  const [slides, setSlides] = useState<PrecapSlide[]>([]);
  const [selected, setSelected] = useState<string[]>([]);
  const [favourites, setFavourites] = useState<number[]>(
    () => readStored<StoredPrecapState>(storageKey)?.favourites?.filter((photo) => photo < tour.photos.length) ?? [],
  );
  const [backdrop, setBackdrop] = useState<PrecapBackdropState>({
    photo: tour.heroPhotos[0] ?? 0,
    tone: "dim",
  });
  const [isChatOpen, setIsChatOpen] = useState(false);
  const [isSoundOn, setIsSoundOn] = useState(false);
  // Functions.
  //
  const buildStory = () => {
    writeStored(storageKey, { answers, favourites });
    setSelected(defaultExtras(tour, answers));
    setSlides(composeStory(tour, answers));
    setScreen("build");
    trackPrecap("build", tour.code, {
      month: answers.month,
      loves: answers.loves.join(","),
      choice: answers.choice,
      hotels: answers.hotels,
      who: answers.who,
    });
  };

  const restart = () => {
    setScreen("wizard");
    setIsChatOpen(false);
    setIsSoundOn(false);
    tones.stop();
    setBackdrop({ photo: tour.heroPhotos[0] ?? 0, tone: "dim" });
    trackPrecap("restart", tour.code);
  };

  const handleToggleExtra = useCallback(
    (id: string) => {
      const next = toggleExtra(tour, selected, id);
      setSelected(next);
      trackPrecap("extra_toggle", tour.code, { extra: id, added: next.includes(id) });
    },
    [tour, selected],
  );

  const handleToggleFavourite = useCallback((photo: number) => {
    setFavourites((previous) =>
      previous.includes(photo) ? previous.filter((entry) => entry !== photo) : [...previous, photo],
    );
  }, []);

  const handleToggleSound = async () => {
    if (isSoundOn) {
      tones.stop();
      setIsSoundOn(false);
      return;
    }

    try {
      await tones.start();
      setIsSoundOn(true);
    } catch {
      setIsSoundOn(false);
    }
  };

  const handleKeyDown = (event: React.KeyboardEvent<HTMLDivElement>) => {
    if (event.key === "Escape") {
      event.stopPropagation();
      if (isChatOpen) {
        setIsChatOpen(false);
      } else {
        onClose();
      }
      return;
    }

    // Keep Tab inside the dialog.
    //
    if (event.key !== "Tab" || !dialogRef.current) {
      return;
    }

    const focusable = [...dialogRef.current.querySelectorAll<HTMLElement>(FOCUSABLE)].filter(
      (element) => element.offsetParent !== null,
    );
    const first = focusable[0];
    const last = focusable[focusable.length - 1];
    if (!first || !last) {
      return;
    }

    if (event.shiftKey && document.activeElement === first) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && document.activeElement === last) {
      event.preventDefault();
      first.focus();
    }
  };
  // Effects.
  //
  useEffect(() => {
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    document.body.classList.add("precap-open");
    dialogRef.current?.focus();

    return () => {
      document.body.style.overflow = previousOverflow;
      document.body.classList.remove("precap-open");
    };
  }, []);

  useEffect(() => {
    if (screen === "story" || isReduced || tour.heroPhotos.length < 2) {
      return;
    }

    const timer = window.setInterval(() => {
      setBackdrop((previous) => {
        const at = tour.heroPhotos.indexOf(previous.photo ?? -1);
        return { photo: tour.heroPhotos[(at + 1) % tour.heroPhotos.length], tone: "dim" };
      });
    }, WIZARD_BACKDROP_SECONDS * 1000);

    return () => window.clearInterval(timer);
  }, [screen, isReduced, tour.heroPhotos]);

  useEffect(() => {
    if (screen === "story") {
      writeStored(storageKey, { answers, favourites });
    }
  }, [screen, storageKey, answers, favourites]);

  return createPortal(
    <div
      className="precap"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) {
          onClose();
        }
      }}
    >
      <div
        ref={dialogRef}
        className="precap__dialog"
        role="dialog"
        aria-modal="true"
        aria-label={`Get inspired: ${tour.name}`}
        tabIndex={-1}
        onKeyDown={handleKeyDown}
      >
        <div className={`precap__card precap__card--${screen}`}>
          <PrecapBackdrop tour={tour} reduced={isReduced} {...backdrop} />
          {screen === "wizard" ? (
            <PrecapWizard
              tour={tour}
              answers={answers}
              onChange={setAnswers}
              onPhoto={(photo) => setBackdrop({ photo, tone: "dim" })}
              onDone={buildStory}
            />
          ) : null}
          {screen === "build" ? (
            <PrecapBuild tour={tour} answers={answers} reduced={isReduced} onDone={() => setScreen("story")} />
          ) : null}
          {screen === "story" ? (
            <>
              <PrecapStory
                tour={tour}
                answers={answers}
                slides={slides}
                selected={selected}
                favourites={favourites}
                reduced={isReduced}
                isChatOpen={isChatOpen}
                isSoundOn={isSoundOn}
                onBackdrop={setBackdrop}
                onToggleExtra={handleToggleExtra}
                onToggleFavourite={handleToggleFavourite}
                onToggleSound={handleToggleSound}
                onMood={tones.mood}
                onOpenChat={() => {
                  setIsChatOpen(true);
                  trackPrecap("chat_open", tour.code);
                }}
                onRestart={restart}
                onClose={onClose}
              />
              <PrecapChat
                tour={tour}
                answers={answers}
                isOpen={isChatOpen}
                onClose={() => setIsChatOpen(false)}
              />
            </>
          ) : null}
        </div>
        <button type="button" className="precap__close" aria-label="Close the explorer" onClick={onClose}>
          <XMarkIcon aria-hidden="true" />
        </button>
      </div>
    </div>,
    document.body,
  );
};

export default PrecapOverlay;
