// Tour Manager helpers the adapter needs, copied from the Llama site's
// `holidayHelpers.ts` and `excursionHelpers.ts` so behaviour matches the tour
// page exactly. Keep them in step when those change.

// Types.
//
import type {
  HolidayDeparture,
  HolidayExtra,
  HolidayFieldData,
  HolidayItineraryItem,
  HolidayLeadPrice,
  HolidayPrice,
  HolidayVersion,
} from "./types.ts";
// Functions.
//
export const isSingleSupplementOption = (optionName?: string | null): boolean =>
  optionName?.trim().toLowerCase() === "pricess";

export const getPackagePrices = (departure: HolidayDeparture): HolidayPrice[] =>
  (departure.elements ?? [])
    .filter((element) => element?.element?.is_package !== false)
    .flatMap((element) => element?.prices ?? [])
    .filter((price): price is HolidayPrice => (price?.value ?? 0) > 0);

const getVersionLeadPrice = (version: HolidayVersion | null): HolidayLeadPrice =>
  version?.elements
    ?.flatMap((element) => element?.options ?? [])
    .find((option) => !isSingleSupplementOption(option?.name) && option?.leadPrice?.value != null)
    ?.leadPrice ?? null;

export function getPrimaryHolidayVersion<T extends HolidayVersion>(
  versions: T[] | null | undefined,
): T | null {
  if (!Array.isArray(versions) || versions.length === 0) {
    return null;
  }

  return versions.find((version) => getVersionLeadPrice(version)?.value != null) ?? versions[0] ?? null;
}

export function getHolidayFieldDisplayValue(
  fields: HolidayFieldData[] | null | undefined,
  fieldName: string,
): string | null {
  const normalizedTarget = fieldName.toLowerCase().replace(/[_\s-]/g, "");
  const field =
    fields?.find((item) => {
      const itemName = item?.name?.toLowerCase().replace(/[_\s-]/g, "");
      return itemName === normalizedTarget;
    }) ?? null;

  if (!field) {
    return null;
  }

  if ("number" in field && typeof field.number === "number") {
    return String(field.number);
  }

  if ("string" in field && typeof field.string === "string") {
    return field.string;
  }

  return null;
}

export function sortItineraryByStartDay(itinerary: HolidayItineraryItem[]): HolidayItineraryItem[] {
  return [...itinerary].sort((a, b) => (a.S ?? 0) - (b.S ?? 0));
}

/** URL-friendly slug that also maps small numbers to words ("2-day" → "two-day"). */
export const slugify = (text: string | null | undefined): string =>
  String(text || "")
    .toLowerCase()
    .replace(/\b1\b/g, "one")
    .replace(/\b2\b/g, "two")
    .replace(/\b3\b/g, "three")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/(^-|-$)+/g, "");

/**
 * Matches an excursion link (e.g. href="#excursions_colonial-lima") against a list
 * of available excursions from holiday version extras.
 */
export function findMatchingExcursion(
  excursions: HolidayExtra[],
  href: string,
  linkText?: string,
): HolidayExtra | null {
  if (!excursions?.length || !href) return null;

  let targetKey = "";
  if (href.includes("#")) {
    const hash = href.split("#")[1] || "";
    targetKey = hash.replace(/^excursions?_?/, "");
  } else {
    targetKey = href.replace(/^.*\/excursions?\/?/, "");
  }

  const targetSlug = slugify(targetKey);
  const textSlug = slugify((linkText || "").replace(/excursions?/gi, "").trim());

  // 1. Exact ID match
  const byId = excursions.find(
    (e) => e.id && (e.id.toLowerCase() === targetKey.toLowerCase() || e.id.toLowerCase() === targetSlug),
  );
  if (byId) return byId;

  // 2. Exact slugified name match
  const byNameSlug = excursions.find((e) => slugify(e.name) === targetSlug);
  if (byNameSlug) return byNameSlug;

  // 3. Name slug prefix or containment match (e.g. "night-at-machu-picchu-el-mapi" vs "night-at-machu-picchu")
  const byNamePrefix = excursions.find((e) => {
    const s = slugify(e.name);
    return s && (targetSlug.startsWith(s) || s.startsWith(targetSlug) || targetSlug.includes(s) || s.includes(targetSlug));
  });
  if (byNamePrefix) return byNamePrefix;

  // 4. Code match (e.g. EX-PE-CL -> ex-pe-cl, or EX-PE-MP-2NDEN containing 2nden)
  const byCode = excursions.find((e) => {
    const c = slugify(e.code);
    return c && (c === targetSlug || targetSlug.includes(c) || c.includes(targetSlug));
  });
  if (byCode) return byCode;

  // 5. Link text matches name
  if (textSlug && textSlug.length > 3) {
    const byText = excursions.find((e) => {
      const s = slugify(e.name);
      return s && (s === textSlug || s.includes(textSlug) || textSlug.includes(s));
    });
    if (byText) return byText;
  }

  // 6. Word overlap match (excluding generic word "day" / "days")
  const targetWords = targetSlug.split("-").filter((w) => w.length > 2 && w !== "day" && w !== "days");
  let bestExtra: HolidayExtra | null = null;
  let bestScore = 0;
  for (const extra of excursions) {
    const nameWords = slugify(extra.name).split("-").filter((w) => w.length > 2 && w !== "day" && w !== "days");
    let score = 0;
    for (const tw of targetWords) {
      if (nameWords.includes(tw)) score++;
    }
    if (score > bestScore && score >= 1) {
      bestScore = score;
      bestExtra = extra;
    }
  }
  if (bestExtra) return bestExtra;

  return null;
}
