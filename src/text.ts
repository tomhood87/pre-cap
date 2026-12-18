// HTML to plain text, for copy coming from a CMS or Tour Manager. Matches the
// behaviour of the Llama site's `toPlainText`, including its `{lang}` blocks.

// Main variables.
//
const HTML_ENTITIES: Record<string, string> = {
  amp: "&",
  lt: "<",
  gt: ">",
  quot: '"',
  apos: "'",
  nbsp: " ",
  ndash: "–",
  mdash: "—",
  lsquo: "‘",
  rsquo: "’",
  ldquo: "“",
  rdquo: "”",
  hellip: "…",
  pound: "£",
  euro: "€",
};
// Functions.
//
const extractLanguageBlock = function extractLanguageBlock(html: string, preferredLanguage = "en"): string {
  const matches = [...html.matchAll(/\{lang\s+([a-z-]+)\}([\s\S]*?)\{\/lang\}/gi)];

  if (!matches.length) {
    return html.replace(/\{\/?lang(?:\s+[a-z-]+)?\}/gi, "");
  }

  const preferred = matches.find((match) => match[1]?.toLowerCase() === preferredLanguage.toLowerCase());
  if (preferred) {
    return preferred[2] ?? "";
  }

  return matches[0]?.[2] ?? html.replace(/\{\/?lang(?:\s+[a-z-]+)?\}/gi, "");
};

const decodeHtmlEntities = function decodeHtmlEntities(value: string): string {
  return value.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (match, entity: string) => {
    if (entity[0] === "#") {
      const codePoint =
        entity[1]?.toLowerCase() === "x" ? Number.parseInt(entity.slice(2), 16) : Number.parseInt(entity.slice(1), 10);
      return Number.isFinite(codePoint) ? String.fromCodePoint(codePoint) : match;
    }

    return HTML_ENTITIES[entity.toLowerCase()] ?? match;
  });
};

/** HTML (possibly with `{lang}` blocks) to a single line of plain text. */
export const toPlainText = function toPlainText(html: string | null | undefined): string {
  if (!html) {
    return "";
  }

  const stripped = extractLanguageBlock(html).replace(/<[^>]*>/g, " ").replace(/\s+/g, " ").trim();
  return decodeHtmlEntities(stripped).replace(/\s+/g, " ").trim();
};
