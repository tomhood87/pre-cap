// Maps tour feed and Algolia records to catalogue entries. Pure, so tests
// can run it directly.

// Properties.
//
/** One tour in a site's list: card-level data only. */
export type CatalogueEntry = {
  slug: string;
  name: string;
  code: string | null;
  image: string | null;
  fromPrice: number | null;
  days: number | null;
  places: string | null;
  months: string | null;
};

// Main variables.
//
const SLUG = /^[a-z0-9][a-z0-9-]{0,150}$/;
// Functions.
//
const str = (value: unknown): string | null => (typeof value === "string" && value.trim() ? value.trim() : null);

const num = (value: unknown): number | null => {
  const parsed = typeof value === "number" ? value : typeof value === "string" ? Number(value) : NaN;
  return Number.isFinite(parsed) && parsed > 0 ? parsed : null;
};

const list = (value: unknown): string | null => (Array.isArray(value) ? value.filter((item) => typeof item === "string").join(", ") || null : str(value));

/** Maps a feed or Algolia record to an entry. Reads the fields Llama's
 * Algolia feed uses, with common alternatives, so most tour feeds work. */
export const toCatalogueEntry = function toCatalogueEntry(record: unknown): CatalogueEntry | null {
  const item = (record ?? {}) as Record<string, unknown>;
  const slug = str(item.slug)?.toLowerCase() ?? null;
  const name = str(item.name) ?? str(item.title);
  if (!slug || !SLUG.test(slug) || !name) {
    return null;
  }

  const images = Array.isArray(item.images) ? (item.images as Array<Record<string, unknown>>) : [];
  const image = str(images[0]?.card) ?? str(images[0]?.hero) ?? str(images[0]?.url) ?? str(item.image);
  const lead = (item.leadPrice ?? {}) as Record<string, unknown>;

  return {
    slug,
    name,
    code: str(item.code),
    image: image && /^https:\/\//.test(image) ? image : null,
    fromPrice: num(lead.value) ?? num(item.fromPrice) ?? num(item.price),
    days: num(item.itineraryDays) ?? num(item.days),
    places: list(item.countries) ?? str(item.locationInformation),
    months: str(item.departureMonthsString),
  };
};

