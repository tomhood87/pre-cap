// A made-up tour for the demo tenant, so the platform can be tried end to end
// without a Tour Manager key. Photos are generated placeholders.

import { appUrl } from "@/lib/appUrl";
// Types.
//
import type { PrecapTour } from "@mrzen/precap";
// Main variables.
//
const PHOTOS = [
  ["00-harbour.svg", "Harbour at dusk"],
  ["01-peaks.svg", "Granite peaks"],
  ["02-lake.svg", "Glacial lake"],
  ["03-market.svg", "Old town market"],
  ["04-forest.svg", "Temperate forest"],
  ["05-glacier.svg", "Glacier front"],
  ["06-steppe.svg", "Open steppe"],
  ["07-coast.svg", "Wild coast"],
  ["08-vineyard.svg", "Valley vineyard"],
  ["09-village.svg", "Fishing village"],
  ["10-ridge.svg", "Ridge trail"],
  ["11-sunset.svg", "Sunset over the fjord"],
] as const;

const YEAR = new Date().getUTCFullYear() + 1;
const range = (value: number): [string, string, number] => [`${YEAR}-01-01`, `${YEAR}-12-31`, value];
const departure = (month: number, price: number, was: number | null = null) => {
  const start = `${YEAR}-${String(month).padStart(2, "0")}-08`;
  const end = `${YEAR}-${String(month).padStart(2, "0")}-17`;
  return { start, end, price, was, single: 640, status: month === 3 ? "Guaranteed" : null, offer: was ? "Save £200" : null };
};
// Functions.
//
export const demoTour = function demoTour(): PrecapTour {
  return {
    slug: "fjords-and-glaciers",
    code: "DEMO10",
    name: "Fjords and Glaciers",
    path: "/tours/fjords-and-glaciers",
    days: 10,
    nights: 9,
    maxGroup: 16,
    photoBase: `${appUrl()}/demo-photos/`,
    photos: PHOTOS.map(([src, caption]) => ({ src, caption })),
    heroPhotos: [11, 1, 5, 2],
    highlights: [
      "Walk to the front of a tidewater glacier",
      "Two nights in a lakeside lodge",
      "Seafood supper in a fishing village",
      "Small group, never more than 16",
    ],
    included: "Flights from the UK, nine nights' hotels with breakfast, all transfers, a tour leader throughout and the excursions marked included.",
    offer: "Save £200 on selected departures",
    themes: [
      { id: "nature", photo: 2, examples: ["Glacier walk", "Lake cruise"] },
      { id: "food", photo: 3, examples: ["Market and cooking class"] },
      { id: "adventure", photo: 10, examples: ["Ridge trail hike"] },
      { id: "culture", photo: 9, examples: ["Fishing village supper"] },
    ],
    places: [
      { id: "harbour-town", name: "Harbour Town", photos: [0, 3, 9], hotels: ["Quayside Hotel"], upgradeHotels: ["The Harbourmaster"], optional: false, firstDay: 1, lastDay: 3 },
      { id: "lake-district", name: "Lake District", photos: [2, 4, 8], hotels: ["Lakeside Lodge"], upgradeHotels: ["Lodge Suites"], optional: false, firstDay: 4, lastDay: 6 },
      { id: "glacier-valley", name: "Glacier Valley", photos: [5, 1, 10], hotels: ["Valley Inn"], upgradeHotels: ["Ice Field Retreat"], optional: false, firstDay: 7, lastDay: 9 },
    ],
    itinerary: [
      { start: 1, end: 1, title: "Fly to Harbour Town", text: "Fly overnight from London and land in the morning. Your leader meets you for the short drive to the quayside.", meals: null, place: "harbour-town", base: "harbour-town", stayNote: null, photos: [0, 9], excursions: [], flight: true },
      { start: 2, end: 2, title: "Harbour Town", text: "A walking tour of the old town and its covered market, then a free afternoon by the water.", meals: "Breakfast", place: "harbour-town", base: "harbour-town", stayNote: null, photos: [3, 0], excursions: ["market-class"], flight: false },
      { start: 3, end: 3, title: "Coast road to the fishing village", text: "Follow the wild coast north, stopping at sea cliffs and a fishing village for lunch.", meals: "Breakfast", place: "harbour-town", base: "harbour-town", stayNote: null, photos: [7, 9], excursions: ["village-supper"], flight: false },
      { start: 4, end: 4, title: "Into the Lake District", text: "Drive inland through forest to the lakeside lodge that is home for two nights.", meals: "Breakfast, dinner", place: "lake-district", base: "lake-district", stayNote: null, photos: [4, 2], excursions: [], flight: false },
      { start: 5, end: 5, title: "Lake District", text: "Choose your day: a cruise to the far shore of the lake, or a guided hike up the ridge trail.", meals: "Breakfast", place: "lake-district", base: "lake-district", stayNote: null, photos: [2, 10], excursions: ["lake-cruise", "ridge-hike"], flight: false },
      { start: 6, end: 6, title: "Valley vineyards", text: "A slow morning, then a visit to a family vineyard in the valley below the lodge.", meals: "Breakfast", place: "lake-district", base: "lake-district", stayNote: null, photos: [8, 4], excursions: [], flight: false },
      { start: 7, end: 7, title: "Over the pass to Glacier Valley", text: "Cross the steppe and climb over the pass, with the first view of the ice field.", meals: "Breakfast", place: "glacier-valley", base: "glacier-valley", stayNote: null, photos: [6, 1], excursions: [], flight: false },
      { start: 8, end: 8, title: "Glacier Valley", text: "Walk with a mountain guide to the front of the glacier and listen for the ice calving.", meals: "Breakfast, lunch", place: "glacier-valley", base: "glacier-valley", stayNote: null, photos: [5, 1], excursions: ["glacier-walk"], flight: false },
      { start: 9, end: 9, title: "Last evening by the fjord", text: "A free day in the valley, then a farewell dinner as the sun sets over the fjord.", meals: "Breakfast, dinner", place: "glacier-valley", base: "glacier-valley", stayNote: null, photos: [11, 10], excursions: [], flight: false },
      { start: 10, end: 10, title: "Fly home", text: "Transfer to the airport for your flight back to London.", meals: "Breakfast", place: null, base: null, stayNote: null, photos: [11], excursions: [], flight: true },
    ],
    excursions: [
      { id: "market-class", name: "Market and cooking class", summary: "Shop the covered market with a local cook, then make lunch together.", photo: 3, place: "harbour-town", prices: [range(65)], fromPrice: 65, themes: ["food", "culture"] },
      { id: "village-supper", name: "Fishing village supper", summary: "Seafood straight off the boats, cooked by a fishing family.", photo: 9, place: "harbour-town", prices: [range(45)], fromPrice: 45, themes: ["food", "culture"] },
      { id: "lake-cruise", name: "Lake cruise", summary: "A boat to the far shore of the lake, with waterfalls and a picnic.", photo: 2, place: "lake-district", prices: [range(80)], fromPrice: 80, themes: ["nature"] },
      { id: "ridge-hike", name: "Ridge trail hike", summary: "A guided six-hour hike along the ridge above the lake.", photo: 10, place: "lake-district", prices: [range(55)], fromPrice: 55, themes: ["adventure", "nature"] },
      { id: "glacier-walk", name: "Glacier walk", summary: "With a mountain guide to the front of the glacier.", photo: 5, place: "glacier-valley", prices: [range(0)], fromPrice: null, themes: ["nature", "adventure"] },
    ],
    exclusive: [["lake-cruise", "ridge-hike"]],
    upgrades: [
      { id: "superior", name: "Superior hotels", detail: "Upgrade every night to the best hotel in each place.", hotels: ["The Harbourmaster", "Lodge Suites", "Ice Field Retreat"], prices: [range(590)], saving: 120 },
    ],
    departures: [departure(2, 3295), departure(3, 3395, 3595), departure(5, 3195), departure(9, 3295), departure(11, 3495, 3695)],
    reviews: {
      rating: 4.8,
      count: 2,
      items: [
        { quote: "The glacier walk was the best day of any holiday I've had, and the group was just the right size.", author: "Sam", date: `${YEAR - 1}-10-02`, rating: 5, holiday: "Fjords and Glaciers" },
        { quote: "Lovely hotels, a brilliant leader and food we're still talking about. We'd go again tomorrow.", author: "Alex", date: `${YEAR - 1}-06-14`, rating: 5, holiday: "Fjords and Glaciers" },
      ],
    },
    contact: { phone: "020 0000 0000", email: "hello@example.com" },
    social: [],
  };
};
