// Social links for the finish slide.

// Types.
//
import type { PrecapTour } from "./types.ts";
// Functions.
//
/** "https://www.instagram.com/llama_travel/" → "Instagram"; YouTube keeps its capital T. */
export const socialLabel = function socialLabel(url: string): string {
  const host = new URL(url).hostname.replace(/^www\./, "");
  if (host.includes("youtube")) {
    return "YouTube";
  }

  const name = host.split(".")[0] ?? host;
  return name.charAt(0).toUpperCase() + name.slice(1);
};

export const socialLinksFromUrls = function socialLinksFromUrls(urls: string[]): PrecapTour["social"] {
  return urls.map((url) => ({ label: socialLabel(url), url }));
};
