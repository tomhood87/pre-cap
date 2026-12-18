// Precap adapter for Tour Manager.
//
// Builds a `PrecapTour` from a Tour Manager holiday: the same data a tour page
// renders, so the story matches the page. Pure and synchronous: fetching the
// holiday, choosing the reviews and knowing the page's path are the caller's
// job, which keeps the adapter free of any one site's code.

import { toPlainText } from "../text.ts";
import {
  findMatchingExcursion,
  getHolidayFieldDisplayValue,
  getPackagePrices,
  getPrimaryHolidayVersion,
  isSingleSupplementOption,
  sortItineraryByStartDay,
} from "./helpers.ts";
// Types.
//
import type {
  PrecapDay,
  PrecapDeparture,
  PrecapExcursion,
  PrecapPlace,
  PrecapPriceRange,
  PrecapReview,
  PrecapReviewInput,
  PrecapTheme,
  PrecapThemeId,
  PrecapTour,
  PrecapUpgrade,
} from "../types.ts";
import type { HolidayData, HolidayExtra, HolidayFieldData, HolidayImage, HolidayVersion } from "./types.ts";

export {
  TOUR_MANAGER_HOLIDAY_QUERY,
  TourManagerUnavailableError,
  fetchTourManagerHoliday,
  withoutUnsyncedDuplicateDepartures,
} from "./client.ts";
export type { FetchTourManagerHolidayOptions, TourManagerConnection } from "./client.ts";
export type * from "./types.ts";
export type { HolidayData as TourManagerHoliday } from "./types.ts";
// Properties.
//
type PhotoRegistry = {
  add: (url: string | null | undefined, caption: string | null | undefined) => number | null;
  list: () => Array<{ url: string; caption: string }>;
};

type RawPackagePrice = { Price?: number | null; Discount?: number | null };

type RawPackageRange = {
  DateFrom?: string | null;
  DateTo?: string | null;
  Prices?: Array<{ GBP?: RawPackagePrice[] | null }> | null;
};

type RawAccommodationPackage = {
  AccommodationPackageID?: number | string | null;
  AccommodationPackageName?: string | null;
  AccommodationPackageDetail?: string | null;
  lstAccommodationPackagePriceRange?: RawPackageRange[] | null;
  lstAccommodationPackageAccommodationMakeUp?: Array<{
    AccommodationHotelName?: string | null;
    Location?: { Name?: string | null } | null;
  }> | null;
};

type RawExcursionPackage = {
  lstExcursionPackageExcursionDetails?: Array<{ Code?: string | null }> | null;
};

export type TourManagerAdapterOptions = {
  /** The tour page's path, for links back to it (dates, sharing). */
  path: string;
  /** Who to call or email; the chat points here when it can't answer. */
  contact: PrecapTour["contact"];
  social?: PrecapTour["social"];
  /** Reviews already chosen for this tour, newest first. */
  reviews?: PrecapReviewInput[];
  /** "Now", for offer deadlines. Defaults to the current time. */
  now?: Date;
};
// Main variables.
//
const MAX_PHOTOS = 48;
const MAX_PLACE_PHOTOS = 6;
const MAX_DAY_PHOTOS = 4;
const MAX_DEPARTURES = 60;
const MAX_REVIEWS = 3;
const DAY_TEXT_LENGTH = 260;
const SUMMARY_LENGTH = 180;

// Keyword patterns that place an excursion or a day under a wizard theme. They
// read the tour's own copy, so a theme only appears when the tour offers it.
const THEME_PATTERNS: Record<PrecapThemeId, RegExp> = {
  history:
    /\b(ruins?|inca|incas|maya|mayan|aztec|temples?|fortress|archaeolog\w*|ancient|histor\w*|colonial|cathedral|monaster\w*|pyramids?|citadel|unesco|conquistador\w*|pre-inca)\b/i,
  food: /\b(food|cook\w*|cuisine|plate|wine\w*|tasting|restaurants?|ceviche|culinary|coffee|chocolate|gastronom\w*|asado|dinner show)\b/i,
  nature:
    /\b(mountains?|valley|lakes?|waterfalls?|falls|glaciers?|volcano\w*|canyon|scenery|scenic|terraces|national park|rainbow|desert|salt flats?|andes|andean|landscapes?|views?)\b/i,
  wildlife:
    /\b(wildlife|birds?|birdlife|condors?|jungle|rainforest|safari|whales?|turtles?|penguins?|sloths?|monkeys?|orangutans?|galapagos|amazon|pantanal|jaguars?|sea lions?)\b/i,
  culture:
    /\b(markets?|crafts?|traditions?|traditional|communit\w*|villages?|tango|samba|music|danc\w*|festivals?|weav\w*|textiles?|artisans?|indigenous)\b/i,
  adventure: /\b(trek\w*|hik\w*|trail|kayak\w*|raft\w*|zip-?lin\w*|climb\w*|cycl\w*|bik\w*|horse\w*)\b/i,
  beach: /\b(beach\w*|coast\w*|islands?|snorkel\w*|swim\w*|bay)\b/i,
  city: /\b(city|cities|plazas?|neighbourhoods?|nightlife|street art|districts?|capital|boulevards?)\b/i,
};
const THEME_ORDER: PrecapThemeId[] = [
  "history",
  "food",
  "nature",
  "wildlife",
  "culture",
  "adventure",
  "beach",
  "city",
];
const MAX_THEMES = 4;
// Copy mentions a lot in passing, so a theme needs a hit in the name or title
// (worth three) or repeated hits early in the description.
const THEME_NAME_WEIGHT = 3;
const THEME_TEXT_LENGTH = 400;
const MIN_THEME_SCORE = 2;
const MAX_THEMES_PER_ITEM = 2;
// Functions.
//
const plain = function plain(value: string | null | undefined): string {
  return toPlainText(value ?? "");
};

/** Cuts text at a sentence end at or before `max`, else at a word end. */
const trimText = function trimText(text: string, max: number): string {
  if (text.length <= max) {
    return text;
  }

  const slice = text.slice(0, max);
  const sentenceEnd = Math.max(slice.lastIndexOf(". "), slice.lastIndexOf("! "), slice.lastIndexOf("? "));

  if (sentenceEnd > max * 0.5) {
    return slice.slice(0, sentenceEnd + 1);
  }

  return `${slice.slice(0, slice.lastIndexOf(" ")).replace(/[,;:\s]+$/, "")}…`;
};

const toId = function toId(value: string): string {
  return value
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/(^-|-$)/g, "");
};

const toDate = function toDate(value: string | null | undefined): string {
  return (value ?? "").slice(0, 10);
};

const mentions = function mentions(text: string, name: string): number {
  const pattern = new RegExp(`(?<!\\w)${name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}(?!\\w)`, "i");
  const match = pattern.exec(text);
  return match ? match.index : -1;
};

const parseJsonField = function parseJsonField<T>(
  fields: HolidayFieldData[] | null | undefined,
  name: string,
): T[] {
  const raw = getHolidayFieldDisplayValue(fields, name);
  if (!raw) {
    return [];
  }

  try {
    const parsed = JSON.parse(raw) as unknown;
    return Array.isArray(parsed) ? (parsed as T[]) : [];
  } catch {
    return [];
  }
};

/** Image titles are captions, except when an editor left the file name. */
const cleanCaption = function cleanCaption(title: string | null | undefined): string {
  const text = plain(title).replace(/\s*,\s*$/, "");
  if (!/^[\w-]+(\.(jpe?g|png|webp))?$/i.test(text) || !text.includes("-")) {
    return text;
  }

  const words = text.replace(/\.\w+$/, "").replace(/[-_]+/g, " ").replace(/\b\d+\b/g, "").trim();
  return words.charAt(0).toUpperCase() + words.slice(1);
};

const createPhotoRegistry = function createPhotoRegistry(): PhotoRegistry {
  const byUrl = new Map<string, number>();
  const photos: Array<{ url: string; caption: string }> = [];

  return {
    add(url, caption) {
      const clean = (url ?? "").trim().split("?")[0];
      if (!clean || !/^https?:\/\//i.test(clean)) {
        return null;
      }

      const known = byUrl.get(clean);
      if (known !== undefined) {
        return known;
      }

      if (photos.length >= MAX_PHOTOS) {
        return null;
      }

      photos.push({ url: clean, caption: cleanCaption(caption) });
      byUrl.set(clean, photos.length - 1);
      return photos.length - 1;
    },
    list: () => photos,
  };
};

const imageUrl = function imageUrl(image: HolidayImage | null | undefined): string | null {
  return image?.gallery || image?.hero || image?.card || image?.ext_card || image?.cta || image?.gallery_thumb || null;
};

const commonPrefix = function commonPrefix(urls: string[]): string {
  if (!urls.length) {
    return "";
  }

  let prefix = urls[0];
  for (const url of urls) {
    while (!url.startsWith(prefix)) {
      prefix = prefix.slice(0, -1);
    }
  }

  return prefix.slice(0, prefix.lastIndexOf("/") + 1);
};

const isExcursion = function isExcursion(extra: HolidayExtra): boolean {
  return (extra.categories ?? []).some(
    (category) => category?.slug === "excursion" || category?.name === "Excursion",
  );
};

/** The themes a piece of copy is really about, strongest first. */
const detectThemes = function detectThemes(name: string, text: string): PrecapThemeId[] {
  const lead = text.slice(0, THEME_TEXT_LENGTH);

  return THEME_ORDER.map((theme) => {
    const pattern = new RegExp(THEME_PATTERNS[theme].source, "gi");
    const score = (pattern.test(name) ? THEME_NAME_WEIGHT : 0) + (lead.match(pattern) ?? []).length;
    return { theme, score };
  })
    .filter((entry) => entry.score >= MIN_THEME_SCORE)
    .sort((a, b) => b.score - a.score)
    .slice(0, MAX_THEMES_PER_ITEM)
    .map((entry) => entry.theme);
};

const packageRanges = function packageRanges(ranges: RawPackageRange[] | null | undefined): {
  prices: PrecapPriceRange[];
  saving: number | null;
} {
  const prices: PrecapPriceRange[] = [];
  let saving: number | null = null;

  for (const range of ranges ?? []) {
    const price = range?.Prices?.[0]?.GBP?.[0];
    if (typeof price?.Price !== "number" || !Number.isFinite(price.Price)) {
      continue;
    }

    prices.push([toDate(range.DateFrom), toDate(range.DateTo), price.Price]);
    if (typeof price.Discount === "number" && price.Discount > 0) {
      saving = price.Discount;
    }
  }

  return { prices, saving };
};

const buildUpgrades = function buildUpgrades(version: HolidayVersion | null): {
  baseHotels: Map<string, string[]>;
  upgrades: PrecapUpgrade[];
  upgradeHotels: Map<string, string[]>;
} {
  const packages = parseJsonField<RawAccommodationPackage>(version?.fields, "accommodation_packages");
  const baseHotels = new Map<string, string[]>();
  const upgradeHotels = new Map<string, string[]>();
  const upgrades: PrecapUpgrade[] = [];

  const addHotel = (target: Map<string, string[]>, location: string, hotel: string) => {
    const key = location.toLowerCase();
    const list = target.get(key) ?? [];
    if (!list.includes(hotel)) {
      list.push(hotel);
    }
    target.set(key, list);
  };

  packages.forEach((pkg, index) => {
    const name = pkg.AccommodationPackageName?.trim() ?? "";
    const { prices, saving } = packageRanges(pkg.lstAccommodationPackagePriceRange);
    const isBase = /^base$/i.test(name) || (index === 0 && prices.every(([, , value]) => value === 0));
    const makeUp = pkg.lstAccommodationPackageAccommodationMakeUp ?? [];

    for (const entry of makeUp) {
      const hotel = entry?.AccommodationHotelName?.trim();
      const location = entry?.Location?.Name?.trim();
      if (hotel && location) {
        addHotel(isBase ? baseHotels : upgradeHotels, location, hotel);
      }
    }

    if (isBase || !name || !prices.length) {
      return;
    }

    upgrades.push({
      id: String(pkg.AccommodationPackageID ?? toId(name)),
      name,
      detail: pkg.AccommodationPackageDetail?.trim() ?? "",
      hotels: makeUp.map((entry) => entry?.AccommodationHotelName?.trim() ?? "").filter(Boolean),
      prices,
      saving,
    });
  });

  // Without packages, a hotel whose cheapest room costs nothing extra is the
  // included one for its location.
  if (!packages.length) {
    for (const accommodation of version?.accommodations ?? []) {
      const location = getHolidayFieldDisplayValue(accommodation.fields, "location_name")?.trim();
      const included = (accommodation.roomTypes ?? []).some((room) =>
        (room?.prices ?? []).some((price) => price?.value === 0),
      );
      if (location && accommodation.name && included) {
        addHotel(baseHotels, location, accommodation.name.trim());
      }
    }
  }

  return { baseHotels, upgrades, upgradeHotels };
};

const buildExclusiveGroups = function buildExclusiveGroups(
  version: HolidayVersion | null,
  excursionIds: Set<string>,
): string[][] {
  // Tour Manager has no "pick one" rule for excursions, but its excursion
  // packages encode one: two packages that share everything but one excursion
  // each are alternatives, so those two excursions are too.
  const packages = parseJsonField<RawExcursionPackage>(version?.fields, "excursion_packages").map(
    (pkg) =>
      new Set(
        (pkg.lstExcursionPackageExcursionDetails ?? [])
          .map((item) => item?.Code?.trim() ?? "")
          .filter((code) => excursionIds.has(code)),
      ),
  );
  const groups: Array<Set<string>> = [];

  for (let a = 0; a < packages.length; a += 1) {
    for (let b = a + 1; b < packages.length; b += 1) {
      const onlyA = [...packages[a]].filter((code) => !packages[b].has(code));
      const onlyB = [...packages[b]].filter((code) => !packages[a].has(code));
      const shared = [...packages[a]].filter((code) => packages[b].has(code));

      if (onlyA.length !== 1 || onlyB.length !== 1 || !shared.length) {
        continue;
      }

      const existing = groups.find((group) => group.has(onlyA[0]) || group.has(onlyB[0]));
      if (existing) {
        existing.add(onlyA[0]);
        existing.add(onlyB[0]);
      } else {
        groups.push(new Set([onlyA[0], onlyB[0]]));
      }
    }
  }

  return groups.map((group) => [...group]);
};

/** Same rule as the dates section: an offer whose "show until" dates have all
 * passed is not shown. */
const isOfferLive = function isOfferLive(text: string, now: Date): boolean {
  const deadlines = [...text.matchAll(/show until\s+(\d{2})\/(\d{2})\/(\d{4})/gi)].map(
    ([, day, month, year]) => new Date(Number(year), Number(month) - 1, Number(day), 23, 59, 59),
  );
  return !deadlines.length || deadlines.some((deadline) => deadline.getTime() >= now.getTime());
};

const buildDepartures = function buildDepartures(version: HolidayVersion | null, now: Date): PrecapDeparture[] {
  const departures: PrecapDeparture[] = [];

  for (const departure of version?.departures ?? []) {
    if (!departure?.start) {
      continue;
    }

    const prices = getPackagePrices(departure);
    const lowest = prices
      .filter((price) => !isSingleSupplementOption(price.option?.name))
      .sort((a, b) => (a.value ?? 0) - (b.value ?? 0))[0];
    const single = prices
      .filter((price) => isSingleSupplementOption(price.option?.name))
      .sort((a, b) => (a.value ?? 0) - (b.value ?? 0))[0];

    if (!lowest?.value) {
      continue;
    }

    const was = lowest.previous_value ?? null;
    const offerText = getHolidayFieldDisplayValue(departure.fields, "discount_detail") ?? "";
    const offer = isOfferLive(offerText, now) ? getHolidayFieldDisplayValue(departure.fields, "discount_detail_short") : null;

    departures.push({
      start: toDate(departure.start),
      end: toDate(departure.end),
      price: lowest.value,
      was: was && was > lowest.value ? was : null,
      single: single?.value ?? null,
      status: getHolidayFieldDisplayValue(departure.fields, "status")?.trim() || null,
      offer: offer ? plain(offer.replace(/<br\s*\/?>/gi, " · ")) : null,
    });

    if (departures.length >= MAX_DEPARTURES) {
      break;
    }
  }

  return departures;
};

const buildReviews = function buildReviews(items: PrecapReviewInput[]): PrecapTour["reviews"] {
  const rated = items.filter((item) => typeof item.rating === "number");
  const rating = rated.length
    ? Math.round((rated.reduce((sum, item) => sum + (item.rating ?? 0), 0) / rated.length) * 10) / 10
    : null;
  const picked: PrecapReview[] = items
    .filter((item) => (item.rating ?? 5) >= 4 && plain(item.text).length > 40)
    .slice(0, MAX_REVIEWS)
    .map((item) => ({
      quote: trimText(plain(item.text), 220),
      author: item.author,
      date: item.date,
      rating: item.rating,
      holiday: item.label ?? "",
    }));

  return { rating, count: items.length, items: picked };
};

/**
 * Builds the Precap view model from a Tour Manager holiday. Everything the
 * story shows comes from here; nothing is specific to one tour or one site.
 */
export const buildPrecapTour = function buildPrecapTour(
  holiday: HolidayData,
  { path, contact, social = [], reviews = [], now = new Date() }: TourManagerAdapterOptions,
): PrecapTour {
  const version = getPrimaryHolidayVersion(holiday.versions);
  const photos = createPhotoRegistry();
  const slug = holiday.slug ?? "";

  // Hero images first, so the intro and backdrops lead with the best shots.
  //
  const heroImages = (holiday.images ?? []).filter((image) => image?.hero && image.published !== false);
  const heroPhotos = heroImages
    .map((image) => photos.add(image.hero, image.title))
    .filter((index): index is number => index !== null);

  // Excursions.
  //
  const excursionExtras = (version?.extras ?? []).filter(isExcursion);
  const placeLocations = (holiday.locations ?? []).filter(
    (location) => location?.name && location.category?.name?.toLowerCase() === "location",
  );
  const placeNameById = new Map(placeLocations.map((location) => [toId(location.name ?? ""), location.name ?? ""]));
  const findPlaceId = (name: string | null | undefined): string | null => {
    const id = toId(name ?? "");
    return id && placeNameById.has(id) ? id : null;
  };
  const excursions: PrecapExcursion[] = excursionExtras.map((extra) => {
    const summary = plain(extra.introduction) || plain(extra.description);
    const lead = extra.images?.[0];
    const fromPrice = Number(getHolidayFieldDisplayValue(extra.fields, "from_price"));

    return {
      id: extra.code || extra.id || toId(extra.name ?? ""),
      name: plain(extra.name),
      summary: trimText(summary, SUMMARY_LENGTH),
      photo: photos.add(imageUrl(lead), lead?.title),
      place: findPlaceId(getHolidayFieldDisplayValue(extra.fields, "location_name")),
      prices: (extra.extraPrices ?? [])
        .filter((price) => typeof price?.value === "number")
        .map((price): PrecapPriceRange => [toDate(price.start), toDate(price.end), price.value as number]),
      fromPrice: Number.isFinite(fromPrice) && fromPrice > 0 ? fromPrice : null,
      themes: detectThemes(extra.name ?? "", summary),
    };
  });
  const excursionIdByExtra = new Map(excursionExtras.map((extra, index) => [extra, excursions[index].id]));

  // Hotels and upgrade packages.
  //
  const { baseHotels, upgrades, upgradeHotels } = buildUpgrades(version);
  const hasHotelData = baseHotels.size > 0;

  // Itinerary days.
  //
  const items = sortItineraryByStartDay(version?.itinerary ?? []);
  const placeNames = placeLocations.map((location) => location.name ?? "");
  const hotelPlaceNames = placeNames.filter((name) => baseHotels.has(name.toLowerCase()));
  let base: string | null = null;

  const itinerary: PrecapDay[] = items.map((item, index) => {
    const start = item.S ?? index + 1;
    const end = item.E ?? start;
    const title = plain(item.title);
    const description = plain(item.description);
    const mealsMatch = /meals included:\s*(.+)$/i.exec(description);
    const text = (mealsMatch ? description.slice(0, mealsMatch.index) : description).trim();
    const isLast = index === items.length - 1;

    // Excursions linked from the day's copy (`#excursions_colonial-lima`).
    const linked = new Set<string>();
    const linkPattern = /<a\b[^>]*href="([^"]*#excursions?_[^"]*)"[^>]*>([\s\S]*?)<\/a>/gi;
    for (const match of (item.description ?? "").matchAll(linkPattern)) {
      const extra = findMatchingExcursion(excursionExtras, match[1], plain(match[2]));
      const id = extra ? excursionIdByExtra.get(extra) : null;
      if (id) {
        linked.add(id);
      }
    }

    // The base is the last place with an included hotel named in the title;
    // otherwise the visitor is still where they slept the night before.
    const titleBases = hotelPlaceNames
      .map((name) => ({ name, at: mentions(title, name) }))
      .filter((entry) => entry.at >= 0)
      .sort((a, b) => a.at - b.at);
    if (titleBases.length) {
      base = titleBases[titleBases.length - 1].name;
    }

    const titlePlace = placeNames
      .map((name) => ({ name, at: mentions(title, name) }))
      .filter((entry) => entry.at >= 0)
      .sort((a, b) => a.at - b.at)[0]?.name;
    const textPlace = placeNames
      .map((name) => ({ name, at: mentions(text, name) }))
      .filter((entry) => entry.at >= 0)
      .sort((a, b) => a.at - b.at)[0]?.name;
    const place = titlePlace ?? textPlace ?? (isLast ? null : base);
    const overnightFlight = /overnight flight|fly overnight|flight home|overnight to/i.test(title);

    const dayPhotos = new Set<number>();
    for (const content of item.content ?? []) {
      for (const image of content?.images ?? []) {
        const photo = photos.add(imageUrl(image), image?.title);
        if (photo !== null) {
          dayPhotos.add(photo);
        }
      }
    }
    for (const id of linked) {
      const photo = excursions.find((excursion) => excursion.id === id)?.photo;
      if (photo !== null && photo !== undefined) {
        dayPhotos.add(photo);
      }
    }

    return {
      start,
      end,
      title,
      text: trimText(text, DAY_TEXT_LENGTH),
      meals: mealsMatch ? mealsMatch[1].trim().replace(/\.$/, "") : null,
      place: place ? toId(place) : null,
      base: isLast || overnightFlight ? null : base ? toId(base) : null,
      stayNote: overnightFlight ? "Overnight flight" : null,
      photos: [...dayPhotos].slice(0, MAX_DAY_PHOTOS),
      excursions: [...linked],
      flight: /\b(fly|flight|flights)\b/i.test(title),
    };
  });

  // Places, in the order the itinerary reaches them.
  //
  const places: PrecapPlace[] = placeLocations
    .map((location) => {
      const name = location.name ?? "";
      const id = toId(name);
      const days = itinerary.filter((day) => day.place === id || day.base === id);
      const placePhotos = new Set<number>();
      const addPhoto = (photo: number | null) => {
        if (photo !== null && placePhotos.size < MAX_PLACE_PHOTOS) {
          placePhotos.add(photo);
        }
      };

      for (const image of holiday.images ?? []) {
        const label = `${image?.title ?? ""} ${(image?.tags ?? []).join(" ")}`;
        if (mentions(label, name) >= 0) {
          addPhoto(photos.add(image?.hero || image?.card, image?.title));
        }
      }
      for (const day of days) {
        day.photos.forEach((photo) => addPhoto(photo));
      }
      for (const image of location.images ?? []) {
        addPhoto(photos.add(imageUrl(image), image?.title));
      }

      return {
        id,
        name,
        photos: [...placePhotos],
        hotels: baseHotels.get(name.toLowerCase()) ?? [],
        upgradeHotels: upgradeHotels.get(name.toLowerCase()) ?? [],
        optional: hasHotelData && !baseHotels.has(name.toLowerCase()),
        firstDay: days[0]?.start ?? 0,
        lastDay: days[days.length - 1]?.end ?? 0,
      };
    })
    .sort((a, b) => (a.firstDay || Number.MAX_SAFE_INTEGER) - (b.firstDay || Number.MAX_SAFE_INTEGER));

  // Days without photos of their own borrow their place's.
  for (const day of itinerary) {
    if (day.photos.length < 2) {
      const place = places.find((entry) => entry.id === day.place || entry.id === day.base);
      for (const photo of place?.photos ?? []) {
        if (day.photos.length >= MAX_DAY_PHOTOS) {
          break;
        }
        if (!day.photos.includes(photo)) {
          day.photos.push(photo);
        }
      }
    }
  }

  // Wizard themes: what this tour has most of.
  //
  const dayThemes = itinerary.map((day) => detectThemes(day.title, day.text));
  const scores = new Map<PrecapThemeId, number>();
  for (const excursion of excursions) {
    excursion.themes.forEach((theme, rank) => scores.set(theme, (scores.get(theme) ?? 0) + (rank ? 1 : 2)));
  }
  for (const found of dayThemes) {
    found.forEach((theme) => scores.set(theme, (scores.get(theme) ?? 0) + 1));
  }

  // Each tile gets its own photo and, where possible, its own examples.
  const usedPhotos = new Set<number>();
  const usedExamples = new Set<string>();
  const themes: PrecapTheme[] = THEME_ORDER.filter((theme) => (scores.get(theme) ?? 0) >= MIN_THEME_SCORE)
    .sort((a, b) => (scores.get(b) ?? 0) - (scores.get(a) ?? 0))
    .slice(0, MAX_THEMES)
    .map((theme) => {
      const matching = excursions
        .filter((excursion) => excursion.themes.includes(theme))
        .sort((a, b) => a.themes.indexOf(theme) - b.themes.indexOf(theme));
      const candidates = [
        ...matching.map((excursion) => excursion.photo),
        ...itinerary.filter((_, index) => dayThemes[index].includes(theme)).flatMap((day) => day.photos),
      ];
      const photo = candidates.find((entry): entry is number => entry !== null && !usedPhotos.has(entry)) ?? null;
      const fresh = matching.map((excursion) => excursion.name).filter((name) => !usedExamples.has(name));
      const examples = (fresh.length ? fresh : matching.map((excursion) => excursion.name)).slice(0, 2);

      if (photo !== null) {
        usedPhotos.add(photo);
      }
      examples.forEach((name) => usedExamples.add(name));

      return { id: theme, photo, examples };
    });

  // Page copy.
  //
  const highlightsHtml =
    (holiday.holiday_content ?? []).find((item) => item?.category?.slug === "holiday-highlights")?.content ?? "";
  const highlights = [...highlightsHtml.matchAll(/<li\b[^>]*>([\s\S]*?)<\/li>/gi)]
    .map((match) => plain(match[1]))
    .filter(Boolean)
    .slice(0, 6);
  const includedItem = (holiday.holiday_content ?? []).find((item) => /what'?s included/i.test(item?.title ?? ""));
  const offer = getHolidayFieldDisplayValue(holiday.fields, "discount_text");
  const versionFields = version?.fields ?? [];
  const days = Number(getHolidayFieldDisplayValue(versionFields, "length_days")) || itinerary.at(-1)?.end || 0;
  const nights = Number(getHolidayFieldDisplayValue(versionFields, "length_nights")) || null;
  const maxGroup = Number(getHolidayFieldDisplayValue(holiday.fields, "max_group_size")) || null;

  const photoList = photos.list();
  const photoBase = commonPrefix(photoList.map((photo) => photo.url));

  return {
    slug,
    code: holiday.code ?? "",
    name: plain(holiday.name),
    path,
    days,
    nights,
    maxGroup,
    photoBase,
    photos: photoList.map((photo) => ({ src: photo.url.slice(photoBase.length), caption: photo.caption })),
    heroPhotos,
    highlights,
    included: includedItem ? trimText(plain(includedItem.content), 600) : null,
    offer: offer ? plain(offer) : null,
    themes,
    places,
    itinerary,
    excursions,
    exclusive: buildExclusiveGroups(version, new Set(excursions.map((excursion) => excursion.id))),
    upgrades,
    departures: buildDepartures(version, now),
    reviews: buildReviews(reviews),
    contact,
    social,
  };
};

/**
 * Whether a tour has enough of its own content for a good story: a real
 * itinerary, enough photos and at least one bookable departure. Tours that fall
 * short get no launcher rather than a thin explorer.
 */
export const isPrecapTourReady = function isPrecapTourReady(tour: PrecapTour): boolean {
  return tour.itinerary.length >= 3 && tour.photos.length >= 6 && tour.departures.length > 0;
};
