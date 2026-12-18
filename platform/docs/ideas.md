# Integration and individual-use ideas

Ideas for after the pilot, roughly in order of payoff for effort. Each notes what it builds on today.

## Getting onto more sites

- **Google Tag Manager template.** Most operators' marketing teams can publish a GTM tag but not change templates. A community template with a "Site ID" field would inject the snippet, and the explorer's `precap` dataLayer events already land in the same container. *Builds on:* the loader and `data-site`.
- **WordPress plugin.** A block and a shortcode that output the snippet, with the tour slug taken from post meta. It covers the long tail of small operators. *Builds on:* `data-tour` and `data-button="none"` with `Precap.open()` for a button in the theme.
- **Tour Manager webhook → revalidate.** When a tour is saved in Tour Manager, call `POST /v1/revalidate/{site}` with the site's server key, so prices and dates update in minutes rather than at the daily refresh. *Builds on:* server keys and snapshots.
- **More data connectors.** These all produce a `PrecapTour`:
  - Rezkit and Tigerbay, both already in Mr Zen's stack
  - on-page extraction (JSON-LD, then a data island the host adds)
  - a CSV or Google Sheet upload for operators with no booking system

  *Builds on:* `TenantSource`, and snapshots for caching.

## Turning stories into bookings

- **Prefilled booking links.** "See dates and book" could open the operator's booking form with the month, departure, hotel upgrade and extras already chosen. Tour Manager's booking flow accepts most of these. *Builds on:* the finish slide and `booking.onSeeDates`.
- **Native CRM destinations.** HubSpot, Pipedrive and Salesforce alongside the webhook, and a Zapier or Make app so any operator can route saved trips anywhere. *Builds on:* `LeadDestination`.
- **Saved-trip email from Precap.** Send the postcard and summary with Resend or Postmark, with a link back to the story. *Builds on:* `/v1/save`, which needs storage and a retention rule first.
- **Conversion events server-side.** GA4 Measurement Protocol and Meta CAPI for `save` and `see_dates`, since ad blockers drop many client events. *Builds on:* usage metering.

## Growth loop

- **Shareable trip pages.** `/t/{id}` renders the visitor's story read-only, with an Open Graph card and a "Made with Precap" link. Store the answers rather than the tour, and re-render from the current snapshot, so prices stay live. *Builds on:* snapshots, plus a `trips` table with a retention period.
- **Embeds for blogs and newsletters.** An oEmbed endpoint and a static preview card that opens the explorer. *Builds on:* the launcher endpoint.

## Individual use (no organisation)

- **Personal workspace on sign-up.** A Logto user with no organisation gets a one-person one automatically, so an independent travel advisor can add a site without a sales call. *Builds on:* `createOrganization`.
- **"Precap any tour" for travellers.** Paste a public tour URL and get a story to share with travel companions, built by the on-page connector from allow-listed operators' pages, with group voting on the extras. It's a consumer route back to operators.
- **Agent mode.** Staff build a Precap while on the phone to a customer and send the link. *Builds on:* shareable trip pages.
- **Sector editions.** Event, conference and wedding itineraries reuse the day-by-day model, each with its own connector. Weddings still need a decision on whether they target guests or couples.

## Platform

- **Billing.** A free tier with a "Made with Precap" mark, and Pro per site with a higher chat budget. Usage is already counted daily per site. Stripe Billing, metered on `model_answer`.
- **Least-privilege Logto access.** Replace the M2M app's full Management API role with a custom role limited to organisations and invitations. Move to a production Logto tenant before launch: M2M and Organizations need Logto's Pro plan there.
