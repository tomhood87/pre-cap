// Unit tests for Precap's pure composition logic.
//
// Run with `npm test`. Node strips the TypeScript types itself.

import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  availableMonths,
  composeStory,
  dayDate,
  defaultAnswers,
  defaultExtras,
  estimatePrice,
  extrasNote,
  formatPrice,
  headline,
  joinList,
  pickRangePrice,
  reconcileAnswers,
  reconcileSnapshot,
  stayFor,
  toggleExtra,
} from "../src/compose.ts";
// Main variables.
//
const range = (value, start = "2027-01-01", end = "2027-12-31") => [start, end, value];

/** A small tour shaped like the real ones, with no real content in it. */
const buildTour = (overrides = {}) => ({
  slug: "sample-tour",
  code: "S01",
  name: "Sample Tour",
  path: "/holidays/sample-tour",
  days: 6,
  nights: 4,
  maxGroup: 18,
  photoBase: "https://cdn.example/images/",
  photos: Array.from({ length: 10 }, (_, index) => ({ src: `p${index}.jpg`, caption: `Photo ${index}, Place` })),
  heroPhotos: [0, 1, 2, 3],
  highlights: [],
  included: "Flights and hotels.",
  offer: null,
  themes: [
    { id: "history", photo: 4, examples: ["Old Town"] },
    { id: "food", photo: 5, examples: ["Cooking"] },
    { id: "nature", photo: 6, examples: [] },
  ],
  places: [
    { id: "city", name: "City", photos: [4, 5], hotels: ["City Hotel"], upgradeHotels: ["City Grand"], optional: false, firstDay: 1, lastDay: 2 },
    { id: "hills", name: "Hills", photos: [6], hotels: ["Hill Lodge"], upgradeHotels: [], optional: false, firstDay: 3, lastDay: 4 },
    { id: "ruins", name: "Ruins", photos: [7], hotels: [], upgradeHotels: [], optional: true, firstDay: 4, lastDay: 4 },
  ],
  itinerary: [
    { start: 1, end: 1, title: "Fly to City", text: "Arrive.", meals: null, place: "city", base: "city", stayNote: null, photos: [4], excursions: [], flight: true },
    { start: 2, end: 2, title: "Old Town or a free day", text: "Explore.", meals: "Breakfast", place: "city", base: "city", stayNote: null, photos: [5, 4], excursions: ["OLD", "COOK"], flight: false },
    { start: 3, end: 3, title: "Drive to Hills", text: "Views.", meals: null, place: "hills", base: "hills", stayNote: null, photos: [6], excursions: [], flight: false },
    { start: 4, end: 4, title: "Ruins by train or on foot", text: "Pick one.", meals: null, place: "ruins", base: "hills", stayNote: null, photos: [7], excursions: ["TRAIN", "TREK"], flight: false },
    { start: 5, end: 6, title: "Fly overnight home", text: "Home.", meals: null, place: "city", base: null, stayNote: "Overnight flight", photos: [4], excursions: [], flight: true },
  ],
  excursions: [
    { id: "OLD", name: "Old Town", summary: "", photo: 4, place: "city", prices: [range(60)], fromPrice: 60, themes: ["history"] },
    { id: "COOK", name: "Cooking", summary: "", photo: 5, place: "city", prices: [range(140)], fromPrice: 140, themes: ["food"] },
    { id: "TRAIN", name: "Ruins by Train", summary: "", photo: 7, place: "ruins", prices: [range(360)], fromPrice: 360, themes: ["history"] },
    { id: "TREK", name: "Ruins on Foot", summary: "", photo: 7, place: "ruins", prices: [range(520)], fromPrice: 520, themes: ["history", "nature"] },
    { id: "GRAND", name: "Grand Train", summary: "", photo: null, place: "ruins", prices: [range(620)], fromPrice: 620, themes: [] },
  ],
  exclusive: [["TRAIN", "TREK"]],
  upgrades: [{ id: "77", name: "City Upgrade", detail: "Upgrade in the city.", hotels: ["City Grand"], prices: [range(269)], saving: 81 }],
  departures: [
    { start: "2027-03-22", end: "2027-03-27", price: 2159, was: 2309, single: 650, status: null, offer: null },
    { start: "2027-03-29", end: "2027-04-03", price: 2029, was: null, single: 650, status: null, offer: null },
    { start: "2027-06-07", end: "2027-06-12", price: 2109, was: null, single: 700, status: null, offer: null },
  ],
  reviews: { rating: 4.8, count: 12, items: [{ quote: "Lovely.", author: "A", date: "2026-05-01", rating: 5, holiday: "Sample" }] },
  contact: { phone: "000", email: "team@example.com" },
  social: [],
  ...overrides,
});

describe("prices", () => {
  it("picks the covering range, then the next, then the latest", () => {
    const ranges = [range(10, "2026-01-01", "2026-12-31"), range(20, "2027-01-01", "2027-12-31")];
    assert.equal(pickRangePrice(ranges, "2027-03-22"), 20);
    assert.equal(pickRangePrice(ranges, "2025-06-01"), 10);
    assert.equal(pickRangePrice(ranges, "2029-01-01"), 20);
    assert.equal(pickRangePrice([], "2027-01-01"), null);
  });

  it("lists bookable months with their lowest price", () => {
    assert.deepEqual(availableMonths(buildTour()), [
      { key: "2027-03", from: 2029 },
      { key: "2027-06", from: 2109 },
    ]);
  });

  it("adds the upgrade, single supplement and extras to the month price", () => {
    const tour = buildTour();
    const answers = { ...defaultAnswers(tour), month: "2027-03", hotels: "77", who: "solo" };
    assert.deepEqual(estimatePrice(tour, answers, ["OLD", "TRAIN"]), {
      base: 2029,
      upgrade: 269,
      single: 650,
      extras: 420,
      total: 3368,
    });
  });

  it("formats whole pounds", () => {
    assert.equal(formatPrice(2029.4), "£2,029");
  });
});

describe("answers", () => {
  it("defaults to the first month, the top two themes and the first either/or option", () => {
    assert.deepEqual(defaultAnswers(buildTour()), {
      month: "2027-03",
      loves: ["history", "food"],
      choice: "TRAIN",
      hotels: "standard",
      who: "couple",
      name: "",
    });
  });

  it("drops stored answers that no longer fit the tour", () => {
    const tour = buildTour();
    const answers = reconcileAnswers(tour, {
      month: "2025-01",
      loves: ["history", "beach"],
      choice: "GONE",
      hotels: "99",
      who: "friends",
      name: "A very long name that goes on and on",
    });
    assert.equal(answers.month, "2027-03");
    assert.deepEqual(answers.loves, ["history"]);
    assert.equal(answers.choice, "TRAIN");
    assert.equal(answers.hotels, "standard");
    assert.equal(answers.who, "couple");
    assert.equal(answers.name.length, 24);
  });
});

describe("extras", () => {
  it("suggests affordable extras that match what the visitor loves, plus their choice", () => {
    const tour = buildTour();
    const answers = { ...defaultAnswers(tour), loves: ["history"], choice: "TREK" };
    assert.deepEqual(defaultExtras(tour, answers), ["OLD", "TREK"]);
  });

  it("lets each interest pick in turn, and stops at four", () => {
    const tour = buildTour({
      excursions: Array.from({ length: 8 }, (_, index) => ({
        id: `E${index}`,
        name: `Extra ${index}`,
        summary: "",
        photo: null,
        place: `place-${index}`,
        prices: [range(50)],
        fromPrice: 50,
        themes: [index % 2 ? "food" : "history"],
      })),
      exclusive: [],
    });
    const answers = { ...defaultAnswers(tour), loves: ["food", "history"], choice: "none" };
    assert.deepEqual(defaultExtras(tour, answers), ["E1", "E0", "E3", "E2"]);
  });

  it("never suggests an extra with no matching interest", () => {
    const tour = buildTour();
    const answers = { ...defaultAnswers(tour), loves: ["nature"], choice: "none" };
    assert.deepEqual(defaultExtras(tour, answers), []);
  });

  it("swaps either/or extras rather than stacking them", () => {
    const tour = buildTour();
    assert.deepEqual(toggleExtra(tour, ["OLD", "TRAIN"], "TREK"), ["OLD", "TREK"]);
    assert.deepEqual(toggleExtra(tour, ["OLD", "TREK"], "TREK"), ["OLD"]);
    assert.deepEqual(toggleExtra(tour, ["OLD"], "COOK"), ["OLD", "COOK"]);
  });

  it("nudges towards a matching extra, then confirms what was added", () => {
    const tour = buildTour();
    const answers = { ...defaultAnswers(tour), loves: ["food"] };
    assert.equal(extrasNote(tour, answers, [], ["OLD", "COOK"], "x"), "Matches what you love: Cooking (£140).");
    assert.equal(extrasNote(tour, answers, ["COOK"], ["OLD", "COOK"], "x"), "You've added Cooking.");
    assert.equal(extrasNote(tour, answers, [], ["GRAND"], "fallback"), "fallback");
  });
});

describe("story", () => {
  it("runs intro, reel, route, one slide per day, reviews, then the finish", () => {
    const tour = buildTour();
    const kinds = composeStory(tour, defaultAnswers(tour)).map((slide) => slide.kind);
    assert.deepEqual(kinds, ["intro", "reel", "route", "day", "day", "day", "day", "day", "review", "finish"]);
  });

  it("skips slides the tour has no content for", () => {
    const tour = buildTour({
      reviews: { rating: null, count: 0, items: [] },
      places: [buildTour().places[0]],
      photos: buildTour().photos.slice(0, 3),
      heroPhotos: [0],
      themes: [],
    });
    const kinds = composeStory(tour, defaultAnswers(tour)).map((slide) => slide.kind);
    assert.deepEqual(kinds, ["intro", "day", "day", "day", "day", "day", "finish"]);
  });

  it("writes the headline from the visitor's interests and choice", () => {
    const tour = buildTour();
    assert.deepEqual(headline(tour, { ...defaultAnswers(tour), loves: ["history", "food"], choice: "TREK" }), {
      lead: "A trip for ",
      focus: "history and great food",
      tail: ", with Ruins on Foot.",
    });
    assert.equal(headline(tour, { ...defaultAnswers(tour), choice: "none" }).tail, ", with Ruins left open.");
  });

  it("puts the visitor in an upgraded hotel only where the upgrade covers", () => {
    const tour = buildTour();
    const upgraded = { ...defaultAnswers(tour), hotels: "77" };
    assert.equal(stayFor(tour, upgraded, tour.itinerary[0]), "City Grand");
    assert.equal(stayFor(tour, upgraded, tour.itinerary[2]), "Hill Lodge");
    assert.equal(stayFor(tour, upgraded, tour.itinerary[4]), "Overnight flight");
  });

  it("dates itinerary days from the month's first departure", () => {
    const date = dayDate(buildTour(), "2027-03", 3);
    assert.equal(date?.toDateString(), new Date(2027, 2, 24).toDateString());
  });

  it("joins lists as prose", () => {
    assert.equal(joinList(["a"]), "a");
    assert.equal(joinList(["a", "b", "c"]), "a, b and c");
  });
});

describe("reconcileSnapshot", () => {
  const tour = buildTour({
    excursions: [
      { id: "a", name: "A", summary: "", photo: null, place: null, prices: [], fromPrice: 10, themes: [] },
      { id: "b", name: "B", summary: "", photo: null, place: null, prices: [], fromPrice: 20, themes: [] },
    ],
    exclusive: [["a", "b"]],
  });

  it("keeps only extras and photos that exist, once each", () => {
    const snapshot = reconcileSnapshot(tour, {
      answers: { month: "nope", who: "group", name: "Tom" },
      selected: ["b", "zzz", "b", 7],
      favourites: [1, 1, 99, -1, 2.5, "3", 4],
    });
    assert.deepEqual(snapshot.selected, ["b"]);
    assert.deepEqual(snapshot.favourites, [1, 4]);
    assert.equal(snapshot.answers.who, "group");
    assert.equal(snapshot.answers.name, "Tom");
  });

  it("lets the later of two exclusive extras win", () => {
    assert.deepEqual(reconcileSnapshot(tour, { selected: ["a", "b"] }).selected, ["b"]);
  });

  it("copes with junk and falls back to the suggested extras", () => {
    for (const junk of [null, undefined, "x", 5, []]) {
      const snapshot = reconcileSnapshot(tour, junk);
      assert.deepEqual(snapshot.favourites, []);
      assert.ok(Array.isArray(snapshot.selected));
    }
  });
});
