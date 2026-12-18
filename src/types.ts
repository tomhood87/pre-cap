// Precap view model.
//
// Every data source (the Tour Manager adapter today; on-page content and
// Algolia later) produces a `PrecapTour`, and everything after that point
// works from it alone. It is often embedded in a page payload, so keep it
// small and flat: photos are listed once and referenced by index, text is
// plain and trimmed, and prices are stored as compact date ranges.

/** An interest the wizard can offer. Derived per tour from its own copy. */
export type PrecapThemeId =
  | "history"
  | "food"
  | "nature"
  | "wildlife"
  | "culture"
  | "adventure"
  | "beach"
  | "city";

/** `[start, end, value]`, dates as `YYYY-MM-DD`. */
export type PrecapPriceRange = [string, string, number];

export type PrecapPhoto = {
  /** Path after `PrecapTour.photoBase`, without transform parameters. */
  src: string;
  caption: string;
};

export type PrecapTheme = {
  id: PrecapThemeId;
  /** Photo index for the wizard tile. */
  photo: number | null;
  /** Up to two excursion or place names that carry the theme. */
  examples: string[];
};

export type PrecapPlace = {
  id: string;
  name: string;
  photos: number[];
  /** Hotels in the base package, i.e. included in the price. */
  hotels: string[];
  /** Hotels the upgrade packages swap in for this place. */
  upgradeHotels: string[];
  /** True when the place is only reached on an optional excursion. */
  optional: boolean;
  /** First and last itinerary day that mentions the place. */
  firstDay: number;
  lastDay: number;
};

export type PrecapDay = {
  start: number;
  end: number;
  title: string;
  text: string;
  /** "Breakfast at the hotel", when the itinerary says. */
  meals: string | null;
  /** Place the day is about, for the stamp and photos. */
  place: string | null;
  /** Place with an included hotel the visitor sleeps in, when known. */
  base: string | null;
  /** "Overnight flight", or null when the day has no night ashore. */
  stayNote: string | null;
  photos: number[];
  /** Excursion ids offered on this day. */
  excursions: string[];
  flight: boolean;
};

export type PrecapExcursion = {
  id: string;
  name: string;
  summary: string;
  photo: number | null;
  place: string | null;
  prices: PrecapPriceRange[];
  /** Fallback when no dated price covers the month. */
  fromPrice: number | null;
  themes: PrecapThemeId[];
};

export type PrecapUpgrade = {
  id: string;
  name: string;
  detail: string;
  hotels: string[];
  prices: PrecapPriceRange[];
  /** Saving against booking the hotels one by one, when Tour Manager has it. */
  saving: number | null;
};

export type PrecapDeparture = {
  start: string;
  end: string;
  price: number;
  was: number | null;
  /** Single supplement for this departure. */
  single: number | null;
  status: string | null;
  offer: string | null;
};

export type PrecapReview = {
  quote: string;
  author: string;
  date: string;
  rating: number | null;
  holiday: string;
};

/** A review as a data source hands it over, before it is trimmed for display. */
export type PrecapReviewInput = {
  text: string;
  author: string;
  date: string;
  rating: number | null;
  /** The tour or trip the review is about. */
  label?: string;
};

export type PrecapTour = {
  slug: string;
  code: string;
  name: string;
  path: string;
  days: number;
  nights: number | null;
  maxGroup: number | null;
  photoBase: string;
  photos: PrecapPhoto[];
  /** Hero images in page order, for the intro and backdrops. */
  heroPhotos: number[];
  highlights: string[];
  included: string | null;
  offer: string | null;
  themes: PrecapTheme[];
  places: PrecapPlace[];
  itinerary: PrecapDay[];
  excursions: PrecapExcursion[];
  /** Groups of excursion ids where taking one rules out the others. */
  exclusive: string[][];
  upgrades: PrecapUpgrade[];
  departures: PrecapDeparture[];
  reviews: {
    rating: number | null;
    count: number;
    items: PrecapReview[];
  };
  contact: {
    phone: string;
    email: string;
  };
  social: Array<{ label: string; url: string }>;
};

export type PrecapWho = "solo" | "couple" | "group";

/** What the visitor tells the wizard. */
export type PrecapAnswers = {
  /** `YYYY-MM`. */
  month: string;
  loves: PrecapThemeId[];
  /** Excursion id from the exclusive choice, or "none". */
  choice: string;
  /** Upgrade id, or "standard". */
  hotels: string;
  who: PrecapWho;
  name: string;
};

/** The personal choices a shared link replays on a frozen copy of the tour:
 * what the visitor answered, the extras they ticked, the photos they hearted.
 * Never an email address, a phone number or anything else they typed to us. */
export type PrecapSnapshot = {
  answers: PrecapAnswers;
  selected: string[];
  favourites: number[];
};

/** The picture shapes a share link can draw: a story (9:16), a feed post
 * (4:5) and a pin (2:3). */
export type PrecapShareFormat = "story" | "post" | "pin";

export type PrecapPrice = {
  base: number;
  upgrade: number;
  single: number;
  extras: number;
  total: number;
};

export type PrecapSlide =
  | { kind: "intro"; duration: number; photo: number | null }
  | { kind: "reel"; duration: number; photos: number[] }
  | { kind: "route"; duration: number; photo: number | null }
  | { kind: "day"; duration: number; day: number }
  | { kind: "review"; duration: number; photo: number | null }
  | { kind: "finish"; duration: 0; photo: number | null };

export type PrecapChatMessage = {
  role: "user" | "assistant";
  text: string;
};
