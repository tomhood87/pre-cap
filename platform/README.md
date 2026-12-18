# Precap platform

The hosted side of Precap: one script tag puts a tour's story on any tenant's tour page. Built on `@mrzen/precap` (this repo's root, vendored in `vendor/`), Next.js 16, deployed on Vercel. Commands below run in `platform/`.

```html
<script src="https://<precap-app>/precap.js" data-site="demo" data-tour="fjords-and-glaciers" async></script>
```

## How it fits together

1. **Loader** (`public/precap.js`, ~7 KB, no dependencies). Runs on the tenant's page. Asks `GET /v1/tours/{tenant}/{tour}/launcher` whether the tour has enough content, then draws the button in Shadow DOM, so the host's CSS can't reach it. On click it opens a full-screen, transparent iframe at `/embed/{tenant}/{tour}?page=<this page>`.
2. **Explorer** (`src/app/embed/…`). Renders the package's `PrecapExplorer` with the tenant's theme tokens. It talks to the page only through `postMessage`, and only to the tenant origin `?page=` was checked against:

   | Message (iframe → page) | The loader… |
   | --- | --- |
   | `{ precap: 1, type: "ready" }` | focuses the iframe |
   | `{ precap: 1, type: "event", event }` | pushes a `precap` event to `window.dataLayer` |
   | `{ precap: 1, type: "see_dates", month, sectionId }` | closes and scrolls to the section (`data-booking-section` overrides) |
   | `{ precap: 1, type: "close" }` | removes the iframe and returns focus to the button |

   `src/proxy.ts` sets `frame-ancestors` to the tenant's origins, so no other site can frame it.
3. **API** (`src/app/v1/…`). Tour data is always built on the server from the tenant's own source, never from the browser.

   | Route | |
   | --- | --- |
   | `GET /v1/tours/{tenant}/{tour}` | The `PrecapTour` view model (CORS for the tenant's origins) |
   | `GET /v1/tours/{tenant}/{tour}/launcher` | Readiness, name, thumbnail, labels: all the loader needs |
   | `POST /v1/chat/{tenant}` | Streams an answer: Claude while the tenant has budget, else rules. Rate limited per visitor, Turnstile on the first question |
   | `POST /v1/save/{tenant}` | Sends a saved trip to the tenant's lead destination (webhook or Basin). Nothing is stored here |
   | `POST /v1/share/{tenant}` | Freezes a visitor's trip (their choices, plus a copy of the tour as it is now, rebuilt server-side) and returns its hosted link and picture URLs. Rate limited, Turnstile |
| `POST /v1/share/{tenant}/email` | Emails that link to up to five friends, one email each, from Precap's sender with the visitor as reply-to. Needs `RESEND_API_KEY` and `PRECAP_EMAIL_FROM`; without them the explorer opens the visitor's own mail app instead |
| `POST /v1/revalidate/{site}` | `Authorization: Bearer <site server key>`, body `{ "slug" }` or empty for every stored tour: refreshes snapshots now |
   | `GET /v1/cron/snapshots` | Daily (Vercel cron, `CRON_SECRET`): refreshes snapshots older than 12 hours |

Hosts with their own button use `data-button="none"`, then `Precap.ready.then((ok) => ok && Precap.open())`.

## Organisations, sites and sign-in

- **Sign-in:** Logto (Mr Zen dev tenant `09bzwz`, app "Precap Admin"). The admin app is at `/admin`.
- **Organisations:** Logto Organizations, with roles `admin` (manage sites, settings and people) and `member` (view). The server reads membership from the Management API through the "Precap Platform M2M" app, so it's always current. Invitations are Logto invitations without Logto's email: the admin copies the link, and the invitee signs in with the invited email to accept it.
- **Sites:** each website is a row in Postgres (`sites`) owned by an organisation, with a public id `site_…`. The admin app shows its snippet:

  ```html
  <script src="https://<precap-app>/precap.js" data-site="site_…" async></script>
  ```

  A site's Tour Manager key and webhook URL and secret are AES-GCM encrypted (`PRECAP_ENCRYPTION_KEY`) and never sent back to the browser. A site's **server key** (`psk_…`, shown once, stored hashed) authorises `POST /v1/revalidate/{site}` from the operator's systems.
- **Snapshots:** each tour's view model is stored in `tour_snapshots` the first time it's opened. It's served for an hour, refreshed from Tour Manager after that, refreshed daily by the cron (`vercel.json`), and kept serving when Tour Manager is down.
- **Shared trips:** the finish slide's **Share** button (and the "Email it to friends" card) freezes a visitor's trip into `shared_trips` and gives it a hosted link, `https://<precap-app>/t/<id>`. Anyone with the link plays that trip, with the prices the sharer saw, without signing up. The row holds the choices and the frozen tour, never an email address or phone number (emailed friends' addresses are not kept either). The social pictures (story 9:16, post 4:5, pin 2:3, and the 1200×630 link preview) are drawn on demand at `/t/<id>/image/{story|post|pin|og}`. The flat reel at `/t/<id>/reel` is a looping, self-playing version (plain HTML and CSS) whose last card links to the tour page; its **Download video** button records the reel in the visitor's browser (canvas and MediaRecorder: MP4 where supported, else WebM; no video server), drawing photos through `/t/<id>/photo/<n>` so they aren't blocked by the CDN's CORS rules. A share expires 180 days after it was last opened; the daily cron deletes expired ones.
- **Usage:** `usage_daily` counts opens, questions, Claude answers, saves, shares and shared-trip opens per site. The monthly chat budget is enforced from it.
- **The demo:** the `demo` site is still defined in code (`src/tenants/`), with a made-up tour, so everything can be tried without a database or keys.

## Database

Supabase Postgres (`precap-db`, London), connected through Vercel, with Drizzle as the ORM. `npm run build` applies `drizzle/` migrations first. After changing `src/db/schema.ts`, run `npm run db:generate` and commit the new migration. Row level security is on for every table with no policies, so Supabase's public REST API can't read them; the app connects as the table owner. Locally, with no `POSTGRES_URL`, an embedded PGlite in `.data/` is created and migrated on first use.

Ideas for what comes next are in [docs/ideas.md](docs/ideas.md).

## Running it

```bash
npm install
npm run dev        # the app on http://localhost:3100
npm run demo:host  # a stand-in tenant page on http://localhost:5050, a separate origin
```

Open http://localhost:5050 for the demo tour page, or http://localhost:3100 for the sign-in front door (`/demo` has the demo snippet). Also `npm test`, `npm run typecheck`, `npm run lint` and `npm run build`.

Settings are listed in `.env.example`. With none of them set it still runs: chat answers from rules, there's no bot check, and rate limits are kept in memory.

## Deploying on Vercel

Set the project's **Root Directory to `platform`** (framework preset Next.js, Node 24, install `npm ci`). In production, set at least `TURNSTILE_SECRET_KEY`, `NEXT_PUBLIC_TURNSTILE_SITE_KEY`, the Upstash Redis integration (`KV_REST_API_URL`, `KV_REST_API_TOKEN`), `ANTHROPIC_API_KEY`, and each tenant's secrets. Set `PRECAP_APP_URL` once a custom domain is chosen.

## Updating the package

At the repo root, bump `version` in `package.json`, then run `npm run vendor:platform`. It tests, packs, swaps the tarball in `vendor/` and reinstalls it here. Commit `vendor/`, `package.json` and `package-lock.json` together.
