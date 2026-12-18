// Unit tests for the Tour Manager adapter, against a small holiday shaped like
// Tour Manager's GraphQL response (with REST extra prices attached).

import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { buildPrecapTour, isPrecapTourReady } from "../src/tour-manager/index.ts";
// Types.
//
import type { TourManagerHoliday } from "../src/tour-manager/index.ts";
// Main variables.
//
const CDN = "https://cdn.example/images/";

const image = (name: string, title: string) => ({
  title,
  published: true,
  hero: `${CDN}${name}.jpg?width=1920&height=658`,
  card: `${CDN}${name}.jpg?width=400&height=300`,
  gallery: `${CDN}${name}.jpg?width=1000&height=620`,
});

const field = (name: string, value: string | number) =>
  typeof value === "number" ? { __typename: "NumberFieldData", name, number: value } : { __typename: "StringFieldData", name, string: value };

const packagePrices = (price: number, discount = 0) => [
  { DateFrom: "2027-01-01T00:00:00", DateTo: "2027-12-31T00:00:00", Prices: [{ GBP: [{ Price: price, Discount: discount }] }] },
];

const extra = (code: string, name: string, location: string, price: number, description: string) => ({
  id: code.toLowerCase(),
  code,
  name,
  description: `<p>${description}</p>`,
  categories: [{ slug: "excursion", name: "Excursion" }],
  fields: [field("location_name", location), field("from_price", String(price))],
  images: [image(code.toLowerCase(), `${name} photo`)],
  extraPrices: [{ start: "2027-01-01", end: "2027-12-31", value: price, currency: "GBP" }],
});

const holiday: TourManagerHoliday = {
  id: "h1",
  slug: "sample-tour",
  name: "Sample &amp; Tour",
  code: "S01",
  fields: [field("max_group_size", 18), field("discount_text", "<b>Book early:</b> save £150")],
  locations: [
    { name: "City", category: { name: "Location" }, images: [image("city-1", "City square")] },
    { name: "Ruins", category: { name: "Location" }, images: [image("ruins-1", "Old ruins")] },
  ],
  images: [image("hero-1", "City square, City"), image("hero-2", "Old ruins, Ruins"), image("hero-3", "my-photo-03.jpg")],
  holiday_content: [
    {
      title: "Holiday Highlights",
      category: { slug: "holiday-highlights" },
      content: "<ul><li><p>See the <strong>City</strong>.</p></li><li>Walk the Ruins.</li></ul>",
    },
    { title: "What's Included", content: "<p>Flights, hotels and guides.</p>" },
  ],
  versions: [
    {
      code: "S01",
      fields: [
        field("length_days", "4"),
        field("length_nights", "3"),
        field(
          "excursion_packages",
          JSON.stringify([
            { lstExcursionPackageExcursionDetails: [{ Code: "EX-OLD" }, { Code: "EX-TRAIN" }] },
            { lstExcursionPackageExcursionDetails: [{ Code: "EX-OLD" }, { Code: "EX-TREK" }] },
          ]),
        ),
        field(
          "accommodation_packages",
          JSON.stringify([
            {
              AccommodationPackageName: "Base",
              lstAccommodationPackagePriceRange: packagePrices(0),
              lstAccommodationPackageAccommodationMakeUp: [{ AccommodationHotelName: "City Hotel", Location: { Name: "City" } }],
            },
            {
              AccommodationPackageID: 77,
              AccommodationPackageName: "City Upgrade",
              AccommodationPackageDetail: "Upgrade in the city.",
              lstAccommodationPackagePriceRange: packagePrices(269, 81),
              lstAccommodationPackageAccommodationMakeUp: [{ AccommodationHotelName: "City Grand", Location: { Name: "City" } }],
            },
          ]),
        ),
      ],
      extras: [
        extra("EX-OLD", "Old Town", "City", 60, "A guided walk through the colonial old town and its cathedral."),
        extra("EX-TRAIN", "Ruins by Train", "Ruins", 360, "Ride the train to the Inca ruins."),
        extra("EX-TREK", "Ruins on Foot", "Ruins", 520, "Trek the trail to the ruins."),
      ],
      itinerary: [
        { S: 1, E: 1, title: "Fly to City", description: "<p>Arrive in City.</p><p><strong>Meals included:</strong> Meal on the flight.</p>" },
        {
          S: 2,
          E: 2,
          title: "Old Town, or a free day in City",
          description: '<p>Take our <a class="tag-link" href="#excursions_old-town"><strong>Old Town excursion</strong></a>.</p>',
        },
        {
          S: 3,
          E: 3,
          title: "Ruins by train or on foot",
          description:
            '<p>Take <a href="#excursions_ruins-by-train">Ruins by Train</a> or <a href="#excursions_ruins-on-foot">Ruins on Foot</a>.</p>',
          content: [{ title: "Ruins", images: [{ title: "Ruins at dawn", gallery: `${CDN}dawn.jpg?width=1300` }] }],
        },
        { S: 4, E: 4, title: "Fly overnight home", description: "<p>Fly home.</p>" },
      ],
      departures: [
        {
          start: "2027-03-22 00:00:00",
          end: "2027-03-25 00:00:00",
          fields: [
            field("discount_detail", "Save £150 show until 31/12/2026"),
            field("discount_detail_short", "Save £150<br>Book by 31 Dec"),
          ],
          elements: [
            {
              element: { is_package: true },
              prices: [
                { value: 2159, previous_value: 2309, option: { name: "Price" } },
                { value: 650, option: { name: "PriceSS" } },
              ],
            },
          ],
        },
        {
          start: "2027-06-07 00:00:00",
          end: "2027-06-10 00:00:00",
          fields: [field("discount_detail", "Save £100 show until 01/01/2026"), field("discount_detail_short", "Save £100")],
          elements: [{ element: { is_package: true }, prices: [{ value: 2109, option: { name: "Price" } }] }],
        },
      ],
    },
  ],
};

const tour = buildPrecapTour(holiday, {
  path: "/holidays/sample-tour",
  contact: { phone: "000", email: "team@example.com" },
  social: [{ label: "Instagram", url: "https://www.instagram.com/example/" }],
  reviews: [{ text: "<p>A wonderful trip, the guides were knowledgeable and kind throughout.</p>", author: "A", date: "2026-05-01", rating: 5, label: "Sample" }],
  now: new Date(2026, 11, 18),
});

describe("tour manager adapter", () => {
  it("copies the basics and the options it is given", () => {
    assert.equal(tour.name, "Sample & Tour");
    assert.equal(tour.days, 4);
    assert.equal(tour.nights, 3);
    assert.equal(tour.maxGroup, 18);
    assert.equal(tour.path, "/holidays/sample-tour");
    assert.equal(tour.contact.email, "team@example.com");
    assert.deepEqual(tour.highlights, ["See the City .", "Walk the Ruins."]);
    assert.equal(tour.offer, "Book early: save £150");
  });

  it("stores photos once, without transforms, under a shared base", () => {
    assert.equal(tour.photoBase, CDN);
    assert.ok(tour.photos.every((photo) => !photo.src.includes("?")));
    assert.equal(new Set(tour.photos.map((photo) => photo.src)).size, tour.photos.length);
    assert.equal(tour.photos[tour.heroPhotos[2]].caption, "My photo");
  });

  it("links days to the excursions their copy points at", () => {
    assert.deepEqual(tour.itinerary[1].excursions, ["EX-OLD"]);
    assert.deepEqual(tour.itinerary[2].excursions, ["EX-TRAIN", "EX-TREK"]);
    assert.equal(tour.itinerary[0].meals, "Meal on the flight");
    assert.equal(tour.itinerary[3].stayNote, "Overnight flight");
    assert.equal(tour.itinerary[3].base, null);
  });

  it("reads either/or excursions from the excursion packages", () => {
    assert.deepEqual(tour.exclusive, [["EX-TRAIN", "EX-TREK"]]);
  });

  it("reads included hotels and upgrades from the accommodation packages", () => {
    const city = tour.places.find((place) => place.id === "city");
    assert.deepEqual(city?.hotels, ["City Hotel"]);
    assert.deepEqual(city?.upgradeHotels, ["City Grand"]);
    assert.equal(tour.places.find((place) => place.id === "ruins")?.optional, true);
    assert.deepEqual(tour.upgrades, [
      {
        id: "77",
        name: "City Upgrade",
        detail: "Upgrade in the city.",
        hotels: ["City Grand"],
        prices: [["2027-01-01", "2027-12-31", 269]],
        saving: 81,
      },
    ]);
  });

  it("prices departures and drops offers past their deadline", () => {
    assert.deepEqual(tour.departures[0], {
      start: "2027-03-22",
      end: "2027-03-25",
      price: 2159,
      was: 2309,
      single: 650,
      status: null,
      offer: "Save £150 · Book by 31 Dec",
    });
    assert.equal(tour.departures[1].offer, null);
  });

  it("trims reviews for display", () => {
    assert.equal(tour.reviews.count, 1);
    assert.equal(tour.reviews.rating, 5);
    assert.equal(tour.reviews.items[0].holiday, "Sample");
  });

  it("is ready only with enough itinerary, photos and departures", () => {
    assert.equal(isPrecapTourReady(tour), true);
    assert.equal(isPrecapTourReady({ ...tour, departures: [] }), false);
  });
});
