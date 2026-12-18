// Precap composition.
//
// Pure functions that turn a `PrecapTour` and the visitor's wizard answers
// into a story, a set of suggested extras and a price estimate. Rules for now;
// `composeStory` is the seam where a model could later pick and order content.
//
// No runtime imports, so it runs anywhere: browser, server or edge.

// Types.
//
import type {
  PrecapAnswers,
  PrecapDeparture,
  PrecapExcursion,
  PrecapPrice,
  PrecapPriceRange,
  PrecapSlide,
  PrecapSnapshot,
  PrecapThemeId,
  PrecapTour,
} from "./types.ts";
// Properties.
//
export type PrecapMonth = { key: string; from: number };

export type PrecapHeadline = { lead: string; focus: string; tail: string };
// Main variables.
//
const MONTH_NAMES = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
];

export const THEME_LABELS: Record<PrecapThemeId, { label: string; phrase: string; fallback: string }> = {
  history: { label: "History and ancient sites", phrase: "history", fallback: "Ruins, temples and old towns" },
  food: { label: "Food and drink", phrase: "great food", fallback: "Markets, kitchens and tastings" },
  nature: { label: "Landscapes and scenery", phrase: "big landscapes", fallback: "Mountains, valleys and views" },
  wildlife: { label: "Wildlife", phrase: "wildlife", fallback: "Birds, animals and wild places" },
  culture: { label: "Markets and traditions", phrase: "markets and traditions", fallback: "Crafts, music and local life" },
  adventure: { label: "Walks and adventure", phrase: "a bit of adventure", fallback: "Trails and active days" },
  beach: { label: "Beaches and coast", phrase: "time by the sea", fallback: "Sand, sea and islands" },
  city: { label: "City life", phrase: "city life", fallback: "Plazas, streets and nightlife" },
};

// An extra costing more than this share of the holiday is a big decision, so
// it is never ticked for the visitor; they tick it themselves.
const SUGGESTED_EXTRA_MAX_SHARE = 0.2;
const SUGGESTED_EXTRAS_PER_PLACE = 2;
const SUGGESTED_EXTRAS_MAX = 4;
const REEL_PHOTOS = 8;
const REEL_SECONDS_PER_PHOTO = 2.6;
const INTRO_PHOTOS = 6;
// Functions.
//
const priceFormatter = new Intl.NumberFormat("en-GB", {
  style: "currency",
  currency: "GBP",
  minimumFractionDigits: 0,
  maximumFractionDigits: 0,
});

export const formatPrice = function formatPrice(value: number): string {
  return priceFormatter.format(Math.round(value));
};

export const monthName = function monthName(key: string): string {
  return MONTH_NAMES[Number(key.slice(5, 7)) - 1] ?? key;
};

export const monthLabel = function monthLabel(key: string): string {
  return `${monthName(key)} ${key.slice(0, 4)}`;
};

/** Joins a list as prose: "a", "a and b", "a, b and c". */
export const joinList = function joinList(items: string[]): string {
  if (items.length < 2) {
    return items[0] ?? "";
  }

  return `${items.slice(0, -1).join(", ")} and ${items[items.length - 1]}`;
};

/**
 * Picks the price row covering `date`; failing that the next one to start
 * after it, then the latest. Mirrors `pickExcursionPrice` for the compact
 * range shape.
 */
export const pickRangePrice = function pickRangePrice(
  ranges: PrecapPriceRange[],
  date: string,
): number | null {
  if (!ranges.length) {
    return null;
  }

  const covering = ranges.find(([start, end]) => start <= date && date <= end);
  if (covering) {
    return covering[2];
  }

  const upcoming = ranges.filter(([start]) => start > date).sort((a, b) => a[0].localeCompare(b[0]));
  if (upcoming.length) {
    return upcoming[0][2];
  }

  return [...ranges].sort((a, b) => b[1].localeCompare(a[1]))[0][2];
};

/** Bookable months with the lowest departure price in each. */
export const availableMonths = function availableMonths(tour: PrecapTour): PrecapMonth[] {
  const months = new Map<string, number>();

  for (const departure of tour.departures) {
    const key = departure.start.slice(0, 7);
    const known = months.get(key);
    if (known === undefined || departure.price < known) {
      months.set(key, departure.price);
    }
  }

  return [...months.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([key, from]) => ({ key, from }));
};

export const departuresInMonth = function departuresInMonth(
  tour: PrecapTour,
  month: string,
): PrecapDeparture[] {
  return tour.departures.filter((departure) => departure.start.startsWith(month));
};

/** The date prices are looked up for: the month's first departure. */
const monthReference = function monthReference(tour: PrecapTour, month: string): string {
  return departuresInMonth(tour, month)[0]?.start ?? `${month}-15`;
};

export const monthFromPrice = function monthFromPrice(tour: PrecapTour, month: string): number {
  return (
    availableMonths(tour).find((entry) => entry.key === month)?.from ??
    Math.min(...tour.departures.map((departure) => departure.price), Number.POSITIVE_INFINITY)
  );
};

export const findExcursion = function findExcursion(
  tour: PrecapTour,
  id: string,
): PrecapExcursion | undefined {
  return tour.excursions.find((excursion) => excursion.id === id);
};

export const excursionPrice = function excursionPrice(
  tour: PrecapTour,
  excursion: PrecapExcursion,
  month: string,
): number {
  return pickRangePrice(excursion.prices, monthReference(tour, month)) ?? excursion.fromPrice ?? 0;
};

export const upgradePrice = function upgradePrice(tour: PrecapTour, id: string, month: string): number {
  const upgrade = tour.upgrades.find((entry) => entry.id === id);
  return upgrade ? pickRangePrice(upgrade.prices, monthReference(tour, month)) ?? 0 : 0;
};

export const singleSupplement = function singleSupplement(tour: PrecapTour, month: string): number | null {
  const values = departuresInMonth(tour, month)
    .map((departure) => departure.single)
    .filter((value): value is number => typeof value === "number" && value > 0);

  return values.length ? Math.min(...values) : null;
};

/** Excursion ids that rule `id` out, per the tour's either/or groups. */
export const exclusiveWith = function exclusiveWith(tour: PrecapTour, id: string): string[] {
  return tour.exclusive.filter((group) => group.includes(id)).flatMap((group) => group.filter((other) => other !== id));
};

/** The wizard's "big choice" group, when the tour has one. */
export const primaryChoice = function primaryChoice(tour: PrecapTour): PrecapExcursion[] {
  return (tour.exclusive[0] ?? [])
    .map((id) => findExcursion(tour, id))
    .filter((excursion): excursion is PrecapExcursion => Boolean(excursion));
};

export const defaultAnswers = function defaultAnswers(tour: PrecapTour): PrecapAnswers {
  return {
    month: availableMonths(tour)[0]?.key ?? "",
    loves: tour.themes.slice(0, 2).map((theme) => theme.id),
    choice: primaryChoice(tour)[0]?.id ?? "none",
    hotels: "standard",
    who: "couple",
    name: "",
  };
};

/** Keeps stored answers only where they still fit this tour's data. */
export const reconcileAnswers = function reconcileAnswers(
  tour: PrecapTour,
  stored: Partial<PrecapAnswers> | null | undefined,
): PrecapAnswers {
  const answers = defaultAnswers(tour);
  if (!stored) {
    return answers;
  }

  const themeIds = tour.themes.map((theme) => theme.id);
  const choiceIds = primaryChoice(tour).map((excursion) => excursion.id);

  return {
    month: availableMonths(tour).some((month) => month.key === stored.month) ? stored.month ?? answers.month : answers.month,
    loves: Array.isArray(stored.loves) ? stored.loves.filter((theme) => themeIds.includes(theme)) : answers.loves,
    choice: stored.choice === "none" || choiceIds.includes(stored.choice ?? "") ? stored.choice ?? answers.choice : answers.choice,
    hotels: tour.upgrades.some((upgrade) => upgrade.id === stored.hotels) ? stored.hotels ?? "standard" : "standard",
    who: stored.who === "solo" || stored.who === "group" || stored.who === "couple" ? stored.who : answers.who,
    name: typeof stored.name === "string" ? stored.name.slice(0, 24) : "",
  };
};

/**
 * Extras to tick before the story starts. Each interest takes a turn picking
 * the best extra left for it (its main theme first), so every interest is
 * represented and the list stays short.
 */
export const defaultExtras = function defaultExtras(tour: PrecapTour, answers: PrecapAnswers): string[] {
  const either = new Set(tour.exclusive.flat());
  const base = monthFromPrice(tour, answers.month);
  const perPlace = new Map<string, number>();
  const picked: string[] = [];
  const candidates = tour.excursions.filter(
    (excursion) =>
      !either.has(excursion.id) &&
      !(Number.isFinite(base) && excursionPrice(tour, excursion, answers.month) > base * SUGGESTED_EXTRA_MAX_SHARE),
  );
  const take = (theme: PrecapThemeId): boolean => {
    const next = candidates
      .filter(
        (excursion) =>
          !picked.includes(excursion.id) &&
          excursion.themes.includes(theme) &&
          (perPlace.get(excursion.place ?? excursion.id) ?? 0) < SUGGESTED_EXTRAS_PER_PLACE,
      )
      .sort((a, b) => a.themes.indexOf(theme) - b.themes.indexOf(theme))[0];
    if (!next) {
      return false;
    }

    const key = next.place ?? next.id;
    perPlace.set(key, (perPlace.get(key) ?? 0) + 1);
    picked.push(next.id);
    return true;
  };

  let progressed = true;
  while (progressed && picked.length < SUGGESTED_EXTRAS_MAX) {
    progressed = false;
    for (const theme of answers.loves) {
      if (picked.length < SUGGESTED_EXTRAS_MAX && take(theme)) {
        progressed = true;
      }
    }
  }

  if (answers.choice !== "none" && findExcursion(tour, answers.choice)) {
    picked.push(answers.choice);
  }

  return picked;
};

export const findPlace = function findPlace(tour: PrecapTour, id: string | null | undefined) {
  return tour.places.find((place) => place.id === id);
};

/** Where the visitor sleeps on a day, given their hotel choice. */
export const stayFor = function stayFor(
  tour: PrecapTour,
  answers: PrecapAnswers,
  day: PrecapTour["itinerary"][number],
): string | null {
  if (day.stayNote) {
    return day.stayNote;
  }

  const place = findPlace(tour, day.base);
  if (!place) {
    return null;
  }

  const upgrade = tour.upgrades.find((entry) => entry.id === answers.hotels);
  const upgraded = upgrade ? place.upgradeHotels.find((hotel) => upgrade.hotels.includes(hotel)) : undefined;
  return upgraded ?? place.hotels[0] ?? null;
};

/** Calendar date of an itinerary day on the month's first departure. */
export const dayDate = function dayDate(tour: PrecapTour, month: string, dayNumber: number): Date | null {
  const start = departuresInMonth(tour, month)[0]?.start;
  if (!start) {
    return null;
  }

  const [year, monthIndex, date] = start.split("-").map(Number);
  return new Date(year, monthIndex - 1, date + dayNumber - 1);
};

/** Adds or removes an extra, dropping any either/or alternative it replaces. */
export const toggleExtra = function toggleExtra(tour: PrecapTour, selected: string[], id: string): string[] {
  if (selected.includes(id)) {
    return selected.filter((entry) => entry !== id);
  }

  const ruledOut = exclusiveWith(tour, id);
  return [...selected.filter((entry) => !ruledOut.includes(entry)), id];
};

/** Month "from" price + hotel upgrade + single supplement + ticked extras. */
export const estimatePrice = function estimatePrice(
  tour: PrecapTour,
  answers: PrecapAnswers,
  selected: string[],
): PrecapPrice {
  const base = monthFromPrice(tour, answers.month);
  const upgrade = answers.hotels === "standard" ? 0 : upgradePrice(tour, answers.hotels, answers.month);
  const single = answers.who === "solo" ? singleSupplement(tour, answers.month) ?? 0 : 0;
  const extras = selected.reduce((sum, id) => {
    const excursion = findExcursion(tour, id);
    return excursion ? sum + excursionPrice(tour, excursion, answers.month) : sum;
  }, 0);
  const safeBase = Number.isFinite(base) ? base : 0;

  return { base: safeBase, upgrade, single, extras, total: safeBase + upgrade + single + extras };
};

const MAX_FAVOURITES = 24;

/**
 * Makes untrusted snapshot JSON safe to replay on `tour`: answers are
 * reconciled against the tour, and extras and hearted photos keep only what
 * exists (exclusive extras resolved the way ticking them would). Used before
 * a snapshot is stored and again before it is shown.
 */
export const reconcileSnapshot = function reconcileSnapshot(tour: PrecapTour, input: unknown): PrecapSnapshot {
  const raw = (input && typeof input === "object" ? input : {}) as Record<string, unknown>;
  const answers = reconcileAnswers(tour, raw.answers as Partial<PrecapAnswers> | null | undefined);
  const wanted = Array.isArray(raw.selected) ? raw.selected : defaultExtras(tour, answers);
  const selected = wanted
    .filter((id): id is string => typeof id === "string" && Boolean(findExcursion(tour, id)))
    .reduce<string[]>((chosen, id) => (chosen.includes(id) ? chosen : toggleExtra(tour, chosen, id)), []);
  const favourites = (Array.isArray(raw.favourites) ? raw.favourites : [])
    .filter((photo): photo is number => Number.isInteger(photo) && photo >= 0 && photo < tour.photos.length)
    .filter((photo, at, all) => all.indexOf(photo) === at)
    .slice(0, MAX_FAVOURITES);

  return { answers, selected, favourites };
};

export const headline = function headline(tour: PrecapTour, answers: PrecapAnswers): PrecapHeadline {
  const phrases = answers.loves.map((theme) => THEME_LABELS[theme]?.phrase).filter(Boolean);
  const choice = answers.choice !== "none" ? findExcursion(tour, answers.choice) : undefined;
  const open = primaryChoice(tour)[0];
  const tail = choice
    ? `, with ${choice.name}.`
    : open?.place
      ? `, with ${tour.places.find((place) => place.id === open.place)?.name ?? open.name} left open.`
      : `, over ${tour.days} days.`;

  return { lead: "A trip for ", focus: phrases.length ? joinList(phrases) : tour.name, tail };
};

/** The line under a slide's extras: a nudge, a confirmation or the fallback. */
export const extrasNote = function extrasNote(
  tour: PrecapTour,
  answers: PrecapAnswers,
  selected: string[],
  excursionIds: string[],
  fallback: string,
): string {
  const hit = excursionIds
    .map((id) => findExcursion(tour, id))
    .find(
      (excursion) =>
        excursion && !selected.includes(excursion.id) && excursion.themes.some((theme) => answers.loves.includes(theme)),
    );
  if (hit) {
    return `Matches what you love: ${hit.name} (${formatPrice(excursionPrice(tour, hit, answers.month))}).`;
  }

  const added = excursionIds.filter((id) => selected.includes(id)).map((id) => findExcursion(tour, id)?.name ?? id);
  return added.length ? `You've added ${joinList(added)}.` : fallback;
};

/** Photos for the intro polaroids: the visitor's interests first. */
export const introPhotos = function introPhotos(tour: PrecapTour, answers: PrecapAnswers): number[] {
  const picked: number[] = [];
  const add = (photo: number | null | undefined) => {
    if (typeof photo === "number" && !picked.includes(photo) && picked.length < INTRO_PHOTOS) {
      picked.push(photo);
    }
  };

  add(tour.heroPhotos[0]);
  tour.themes.filter((theme) => answers.loves.includes(theme.id)).forEach((theme) => add(theme.photo));
  tour.heroPhotos.slice(1).forEach(add);
  tour.places.forEach((place) => add(place.photos[0]));

  return picked;
};

/** Photos for the reel: the visitor's interests, then each place in route
 * order, then heroes. */
const reelPhotos = function reelPhotos(tour: PrecapTour, answers: PrecapAnswers): number[] {
  const picked: number[] = [];
  const add = (photo: number | null | undefined) => {
    if (typeof photo === "number" && !picked.includes(photo) && picked.length < REEL_PHOTOS) {
      picked.push(photo);
    }
  };

  tour.themes.filter((theme) => answers.loves.includes(theme.id)).forEach((theme) => add(theme.photo));
  tour.places.forEach((place) => add(place.photos[0]));
  tour.places.forEach((place) => add(place.photos[1]));
  tour.heroPhotos.forEach(add);

  return picked;
};

export const composeStory = function composeStory(tour: PrecapTour, answers: PrecapAnswers): PrecapSlide[] {
  const hero = (index: number) => tour.heroPhotos[index] ?? tour.heroPhotos[0] ?? null;
  const slides: PrecapSlide[] = [{ kind: "intro", duration: 7, photo: introPhotos(tour, answers)[0] ?? hero(0) }];
  const reel = reelPhotos(tour, answers);

  if (reel.length >= 4) {
    slides.push({ kind: "reel", duration: Math.round(reel.length * REEL_SECONDS_PER_PHOTO), photos: reel });
  }

  if (tour.places.filter((place) => place.firstDay > 0).length >= 2) {
    slides.push({ kind: "route", duration: 8, photo: hero(1) });
  }

  tour.itinerary.forEach((day, index) => {
    slides.push({ kind: "day", duration: day.excursions.length ? 15 : 10, day: index });
  });

  if (tour.reviews.items.length) {
    slides.push({ kind: "review", duration: 11, photo: hero(2) });
  }

  slides.push({ kind: "finish", duration: 0, photo: hero(3) });

  return slides;
};

/** CDN URL for one of the tour's photos at a given size. */
export const photoUrl = function photoUrl(
  tour: Pick<PrecapTour, "photoBase" | "photos">,
  index: number | null | undefined,
  width: number,
  height: number,
): string | null {
  const photo = typeof index === "number" ? tour.photos[index] : undefined;
  if (!photo) {
    return null;
  }

  return `${tour.photoBase}${photo.src}?width=${width}&height=${height}&aspect_ratio=${width}%3A${height}&crop_gravity=center&quality=70`;
};

export const photoCaption = function photoCaption(tour: PrecapTour, index: number | null | undefined): string {
  return typeof index === "number" ? tour.photos[index]?.caption ?? "" : "";
};
