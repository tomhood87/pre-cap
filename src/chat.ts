// Precap chat: the grounding document a model answers from, starter
// questions, and rules-based answers for when no model is available.

import {
  availableMonths,
  departuresInMonth,
  excursionPrice,
  findExcursion,
  formatPrice,
  joinList,
  monthLabel,
  monthName,
  primaryChoice,
  singleSupplement,
  upgradePrice,
} from "./compose.ts";
// Types.
//
import type { PrecapExcursion, PrecapTour } from "./types.ts";
// Main variables.
//
const MAX_GROUNDING_DEPARTURES = 24;
// Functions.
//
const normalise = function normalise(value: string): string {
  return value
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "");
};

const currentMonth = function currentMonth(tour: PrecapTour, preferred?: string | null): string {
  const months = availableMonths(tour);
  return months.some((month) => month.key === preferred) ? (preferred as string) : months[0]?.key ?? "";
};

const placeName = function placeName(tour: PrecapTour, id: string | null): string | null {
  return tour.places.find((place) => place.id === id)?.name ?? null;
};

const shortDate = function shortDate(iso: string): string {
  const [year, month, day] = iso.split("-").map(Number);
  return new Date(year, month - 1, day).toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short" });
};

const dayLabel = function dayLabel(start: number, end: number): string {
  return start === end ? `Day ${start}` : `Days ${start}–${end}`;
};

const describeExcursion = function describeExcursion(
  tour: PrecapTour,
  excursion: PrecapExcursion,
  month: string,
): string {
  const alternatives = tour.exclusive
    .filter((group) => group.includes(excursion.id))
    .flatMap((group) => group.filter((id) => id !== excursion.id))
    .map((id) => findExcursion(tour, id)?.name)
    .filter((name): name is string => Boolean(name));
  const days = tour.itinerary.filter((day) => day.excursions.includes(excursion.id)).map((day) => dayLabel(day.start, day.end));

  return [
    `${excursion.name} is an optional excursion, not part of the holiday price: from ${formatPrice(excursionPrice(tour, excursion, month))} per person.`,
    days.length ? `It's offered on ${joinList(days).toLowerCase()}.` : "",
    alternatives.length ? `It's an either/or with ${joinList(alternatives)}, so you'd choose one.` : "",
  ]
    .filter(Boolean)
    .join(" ");
};

/**
 * The only facts the chat model may use. Plain, compact and derived from the
 * `PrecapTour`, so the model sees exactly what the explorer shows.
 */
export const buildChatGrounding = function buildChatGrounding(tour: PrecapTour): Record<string, unknown> {
  const months = availableMonths(tour);

  return {
    tour: tour.name,
    code: tour.code,
    lengthDays: tour.days,
    lengthNights: tour.nights,
    maxGroupSize: tour.maxGroup,
    highlights: tour.highlights,
    included: tour.included,
    offer: tour.offer,
    pricesArePerPersonFromPricesInGbpIncludingUkFlights: true,
    fromPriceByMonth: Object.fromEntries(months.map((month) => [monthLabel(month.key), month.from])),
    departures: tour.departures.slice(0, MAX_GROUNDING_DEPARTURES).map((departure) => ({
      start: departure.start,
      end: departure.end,
      price: departure.price,
      wasPrice: departure.was,
      singleSupplement: departure.single,
      status: departure.status,
      offer: departure.offer,
    })),
    moreDeparturesOnTheTourPage: tour.departures.length > MAX_GROUNDING_DEPARTURES,
    itinerary: tour.itinerary.map((day) => ({
      days: dayLabel(day.start, day.end),
      title: day.title,
      summary: day.text,
      meals: day.meals,
      optionalExcursions: day.excursions.map((id) => findExcursion(tour, id)?.name).filter(Boolean),
    })),
    optionalExcursions: tour.excursions.map((excursion) => ({
      name: excursion.name,
      place: placeName(tour, excursion.place),
      fromPrice: excursionPrice(tour, excursion, months[0]?.key ?? ""),
      summary: excursion.summary,
    })),
    chooseOneOf: tour.exclusive.map((group) => group.map((id) => findExcursion(tour, id)?.name).filter(Boolean)),
    hotels: tour.places
      .filter((place) => place.hotels.length || place.upgradeHotels.length)
      .map((place) => ({ place: place.name, included: place.hotels, upgrades: place.upgradeHotels })),
    hotelUpgradePackages: tour.upgrades.map((upgrade) => ({
      name: upgrade.name,
      detail: upgrade.detail,
      fromPrice: upgradePrice(tour, upgrade.id, months[0]?.key ?? ""),
      saving: upgrade.saving,
    })),
    reviews: tour.reviews.count
      ? { averageRating: tour.reviews.rating, count: tour.reviews.count }
      : "No reviews for this tour are on the page.",
    contact: tour.contact,
  };
};

/** Starter questions, worded for this tour. */
export const chatSuggestions = function chatSuggestions(tour: PrecapTour): string[] {
  const months = availableMonths(tour);
  const headline = primaryChoice(tour)[0] ?? tour.excursions[0];
  const laterMonth = months[Math.min(3, months.length - 1)];

  return [
    "What's included?",
    headline ? `Is ${headline.name} included?` : "",
    laterMonth ? `What would ${monthName(laterMonth.key)} cost?` : "",
    "How big are the groups?",
  ].filter(Boolean);
};

/**
 * Rules-based answers from the tour data alone. Used when the model is not
 * configured or does not answer, and never guesses: anything it cannot find
 * points to the team.
 */
export const answerFromTour = function answerFromTour(
  tour: PrecapTour,
  question: string,
  preferredMonth?: string | null,
): string {
  const text = normalise(question);
  const month = currentMonth(tour, preferredMonth);
  const months = availableMonths(tour);
  const askedMonth = months.find(
    (entry) =>
      text.includes(normalise(monthName(entry.key))) ||
      new RegExp(`\\b${normalise(monthName(entry.key)).slice(0, 3)}\\b`).test(text),
  );
  const excursion = tour.excursions.find((entry) => {
    const name = normalise(entry.name);
    return text.includes(name) || name.split(/\s+/).filter((word) => word.length > 4).some((word) => text.includes(word));
  });
  const dayMatch = /\bday\s+(\d{1,2})\b/.exec(text);
  const contact = `Llama's team can tell you for sure: ${tour.contact.phone} or ${tour.contact.email}.`;

  if (dayMatch) {
    const number = Number(dayMatch[1]);
    const day = tour.itinerary.find((entry) => entry.start <= number && number <= entry.end);
    if (day) {
      return `${dayLabel(day.start, day.end)}: ${day.title}. ${day.text}${day.meals ? ` Meals: ${day.meals}.` : ""}`;
    }
  }

  if (excursion && /\b(includ|price|cost|much|optional|extra|excursion|worth|book|add)\w*/.test(text)) {
    return describeExcursion(tour, excursion, askedMonth?.key ?? month);
  }

  if (askedMonth || /\b(cost|price|how much|budget|expensive|cheap)\b|£/.test(text)) {
    const key = askedMonth?.key ?? month;
    const from = months.find((entry) => entry.key === key)?.from;
    const dates = departuresInMonth(tour, key).slice(0, 3);
    const single = /\b(solo|alone|single|own|myself|one person)\b/.test(text) ? singleSupplement(tour, key) : null;
    if (!from) {
      return `I can't see departures for that month on this tour's page. ${contact}`;
    }

    return [
      `A ${monthLabel(key)} departure is from ${formatPrice(from)} per person, including flights from the UK.`,
      single ? `Travelling on your own adds a single supplement, from ${formatPrice(single)}.` : "",
      dates.length
        ? `Dates that month: ${dates.map((departure) => `${shortDate(departure.start)} (${formatPrice(departure.price)})`).join(", ")}.`
        : "",
      "Optional excursions and hotel upgrades cost extra.",
    ]
      .filter(Boolean)
      .join(" ");
  }

  if (excursion) {
    return describeExcursion(tour, excursion, month);
  }

  if (/\b(excursions?|optional|extras?|activities|things to do)\b/.test(text)) {
    const list = tour.excursions
      .slice(0, 8)
      .map((entry) => `${entry.name} (${formatPrice(excursionPrice(tour, entry, month))})`);
    return list.length
      ? `Optional excursions on this tour: ${joinList(list)}. They're priced per person and booked on top of the holiday.`
      : `This tour's page doesn't list optional excursions. ${contact}`;
  }

  if (/\b(includ|cover|flights?|meals?|breakfast|food|transfer|guide)\w*/.test(text)) {
    return tour.included
      ? `${tour.included.slice(0, 420)}${tour.included.length > 420 ? "…" : ""}`
      : `The page doesn't spell that out for this tour. ${contact}`;
  }

  if (/\b(hotels?|stay|sleep|accommodation|room|upgrade)\w*/.test(text)) {
    const included = tour.places
      .filter((place) => place.hotels.length)
      .map((place) => `${joinList(place.hotels)} in ${place.name}`);
    const upgrades = tour.upgrades.map(
      (upgrade) => `${upgrade.name} (${upgrade.detail || joinList(upgrade.hotels)}), from ${formatPrice(upgradePrice(tour, upgrade.id, month))}`,
    );
    if (!included.length && !upgrades.length) {
      return `Hotel details are on the tour page under Accommodation. ${contact}`;
    }

    return [
      included.length ? `Included hotels: ${joinList(included)}.` : "",
      upgrades.length ? `Upgrades: ${upgrades.join("; ")}.` : "",
    ]
      .filter(Boolean)
      .join(" ");
  }

  if (/\b(group|size|solo|alone|single|people)\w*/.test(text)) {
    const single = singleSupplement(tour, month);
    return [
      tour.maxGroup ? `Groups are a maximum of ${tour.maxGroup} people.` : "The page doesn't give a group size.",
      single ? `The single supplement in ${monthLabel(month)} is from ${formatPrice(single)}.` : "",
    ]
      .filter(Boolean)
      .join(" ");
  }

  if (/\b(dates?|when|depart\w*|months?|season|availab\w*)\b/.test(text)) {
    const list = months.map((entry) => monthName(entry.key));
    return list.length
      ? `Departures run in ${joinList(list)} (${months[0].key.slice(0, 4)}${
          months.at(-1)?.key.slice(0, 4) !== months[0].key.slice(0, 4) ? `–${months.at(-1)?.key.slice(0, 4)}` : ""
        }). The next is ${shortDate(tour.departures[0].start)} ${tour.departures[0].start.slice(0, 4)}, from ${formatPrice(tour.departures[0].price)}.`
      : `There are no bookable dates on the page right now. ${contact}`;
  }

  if (/\b(reviews?|recommend|rating|rated|feedback)\b/.test(text)) {
    return tour.reviews.count
      ? `Travellers rate this tour ${tour.reviews.rating ?? "highly"} out of 5 across ${tour.reviews.count} reviews.`
      : `There aren't reviews for this exact tour on the page. ${contact}`;
  }

  const place = tour.places.find((entry) => text.includes(normalise(entry.name)));
  if (place) {
    const days = tour.itinerary.filter((day) => day.place === place.id || day.base === place.id);
    return days.length
      ? `${place.name} is on ${joinList(days.map((day) => dayLabel(day.start, day.end).toLowerCase()))}.${
          place.optional ? " It's reached on an optional excursion." : ""
        }${place.hotels.length ? ` You stay at ${joinList(place.hotels)}.` : ""}`
      : `${place.name} is part of this tour. ${contact}`;
  }

  if (/\b(fit|fitness|hard|difficult|altitude|physical|walking|mobility)\b/.test(text)) {
    return `The page doesn't give a fitness or altitude rating for this tour, so I'd rather not guess. ${contact}`;
  }

  return `I don't have that on this tour's page, so I'd rather not guess. ${contact}`;
};
