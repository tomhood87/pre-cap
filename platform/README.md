# Precap platform

The hosted side of Precap: one script tag puts a tour's story on any tenant's tour page. Built on `@mrzen/precap` (this repo's root, vendored in `vendor/`), Next.js 16, deployed on Vercel. Commands below run in `platform/`.

```html
<script src="https://<precap-app>/precap.js" data-tenant="demo" data-tour="fjords-and-glaciers" async></script>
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
   | `POST /v1/revalidate/{tenant}` | `Authorization: Bearer $PRECAP_REVALIDATE_SECRET`, body `{ "slug" }` or empty: drops cached tour data |

Hosts with their own button use `data-button="none"`, then `Precap.ready.then((ok) => ok && Precap.open())`.

## Tenants

Defined in code for now: `src/tenants/index.ts`, typed by `src/lib/tenants/types.ts`. Each tenant has its origins, data source (`tour-manager` or `fixture`), tour path template, contact details, theme tokens, labels, chat settings (on/off, model, daily per-visitor cap, monthly budget), lead destination and booking section. Secrets are environment variable *names* (`apiKeyEnv`, `urlEnv`), never values.

The `demo` tenant serves a made-up tour with placeholder photos, so everything can be tried without a Tour Manager key.

Next: the admin app moves tenants to Postgres behind the same `TenantStore` interface, with organisations, users and roles from Logto.

## Running it

```bash
npm install
npm run dev        # the app on http://localhost:3100
npm run demo:host  # a stand-in tenant page on http://localhost:5050, a separate origin
```

Open http://localhost:5050. Also `npm test`, `npm run typecheck`, `npm run lint` and `npm run build`.

Settings are listed in `.env.example`. With none of them set it still runs: chat answers from rules, there's no bot check, and rate limits are kept in memory.

## Deploying on Vercel

Set the project's **Root Directory to `platform`** (framework preset Next.js, Node 24, install `npm ci`). In production, set at least `TURNSTILE_SECRET_KEY`, `NEXT_PUBLIC_TURNSTILE_SITE_KEY`, the Upstash Redis integration (`KV_REST_API_URL`, `KV_REST_API_TOKEN`), `ANTHROPIC_API_KEY`, and each tenant's secrets. Set `PRECAP_APP_URL` once a custom domain is chosen.

## Updating the package

At the repo root, bump `version` in `package.json`, then run `npm run vendor:platform`. It tests, packs, swaps the tarball in `vendor/` and reinstalls it here. Commit `vendor/`, `package.json` and `package-lock.json` together.
