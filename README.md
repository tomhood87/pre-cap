# @mrzen/precap

Precap tells a tour's itinerary as a personal, shareable story. A visitor answers a few questions (when, what they love, the tour's big either/or choice, hotels, who's coming), then swipes through the trip day by day with a running price, ticks extras, hearts photos for a postcard, and asks a chat that only answers from that tour's own details.

It started as the Tour Explorer on llamatravel.com and is being made standalone: first as this package shared by Mr Zen's sites, later as an embeddable script backed by a central multi-tenant service.

## Repository layout

| Path | What it is |
| --- | --- |
| `src/`, `scss/`, `test/` | The `@mrzen/precap` package |
| `platform/` | The hosted service (Next.js on Vercel): the embed loader, the iframe explorer and the public API. See `platform/README.md` |
| `integrations/llama/` | The patch that puts the package on llamatravel.com |

The platform installs the package as a vendored tarball (`platform/vendor/`), not linked source, so Vercel builds it from `platform/` alone. After changing the package, bump `version` and run `npm run vendor:platform`.

## Entry points

| Import | What it is | Runs |
| --- | --- | --- |
| `@mrzen/precap` | The `PrecapTour` view model, story composition, pricing, chat grounding and rules-based answers | Anywhere (no runtime dependencies) |
| `@mrzen/precap/tour-manager` | `buildPrecapTour(holiday, options)`: the adapter from a Tour Manager holiday; `fetchTourManagerHoliday({ connection, slug, init })`: fetches one with retries, extras order and excursion prices | Anywhere with `fetch` |
| `@mrzen/precap/react` | `PrecapLauncher`: the sticky button and the lazily loaded overlay; `PrecapExplorer`: the overlay alone, open at once, for hosts that draw their own button (the hosted embed) | Browser (client component) |
| `@mrzen/precap/server` | `readPrecapChatRequest`, `streamPrecapAnswer` (Claude, with rules fallback), chat pass and Turnstile helpers | Node |
| `@mrzen/precap/scss/precap.scss` | Styles, themed through `--precap-*` custom properties | Sass |

Peer dependencies: `react` and `react-dom` 19, `@heroicons/react` 2, and `@anthropic-ai/sdk` 1.13+ for the server entry only.

## Using it on a site

1. **Build the tour** on the server from data the page already has:

   ```ts
   import { socialLinksFromUrls } from "@mrzen/precap";
   import { buildPrecapTour, isPrecapTourReady } from "@mrzen/precap/tour-manager";

   const tour = buildPrecapTour(holiday, {
     path: `/holidays/${slug}`,
     contact: { phone: "020 7263 3000", email: "mail@llamatravel.com" },
     social: socialLinksFromUrls(["https://www.instagram.com/llama_travel/"]),
     reviews, // { text, author, date, rating, label }[]
   });
   ```

   Render nothing when `isPrecapTourReady(tour)` is false (too little itinerary, photos or departures for a good story).

2. **Render the launcher** from a client component, passing the site's integrations. All are optional:

   ```tsx
   <PrecapLauncher
     tour={tour}
     labels={{ title: "Get inspired", subtitle: "Your trip tells a story" }}
     integrations={{
       chatEndpoint: "/api/precap/chat",
       challenge, // bot check: { enabled, render, getToken, reset }
       saveTrip, // (trip, challengeId) => Promise<boolean>; omit to keep saves on the device
       onEvent, // analytics; defaults to a `precap` event on window.dataLayer
       booking: { sectionId: "dates-prices" }, // or { onSeeDates(month) } to handle it yourself
       pageUrl, // the tour page's absolute URL; needed inside an iframe
       operator: "Llama Travel", // printed on the postcard and in the quote form
       share, // optional: { createLink(snapshot, challengeId), emailFriends? }; adds the Share button
     }}
   />
   ```

3. **Add a chat route** that looks the tour up by slug (never trust tour data sent by the browser), applies the site's rate limits and bot check, then streams `streamPrecapAnswer({ tour, question, history, month, operator })`. Set `X-Precap-Chat-Mode` (`claude` or `rules`) and, after a successful check, `X-Precap-Chat-Pass` from `issueChatPass`. Without `ANTHROPIC_API_KEY`, answer with `answerFromTour` from the core entry.

4. **Include the styles** and map the tokens to the site's theme:

   ```scss
   @use "@mrzen/precap/scss/precap";

   .precap,
   .precap-launcher {
     --precap-ink: var(--mz-primary-900);
     --precap-accent: var(--mz-base-yellow);
     --precap-display: var(--mz-secondary-font);
   }
   ```

## Analytics

One `precap` dataLayer event per interaction, with `precap_action` set to `open`, `wizard_step`, `build`, `slide_view`, `extra_toggle`, `chat_open`, `chat_question`, `save`, `see_dates`, `finish` or `restart`, plus `tour_code` and choice details. Payloads never include what the visitor typed.

## Development

```bash
npm install
npm test          # node --test, straight from the TypeScript sources
npm run typecheck
npm run check:scss
npm run build     # dist/ with declarations
npm run pack:vendor
```

`npm run pack:vendor` builds and writes a tarball to `.packs/`, which a site can vendor and depend on with `"@mrzen/precap": "file:./vendor/mrzen-precap-0.1.0.tgz"` until the package is published to a registry.

The composition and adapter modules must stay free of runtime imports beyond relative ones, so the tests can run them with Node's type stripping.
