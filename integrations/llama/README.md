# Precap on llamatravel.com

Everything needed to put `@mrzen/precap` on Llama's holiday pages, as one patch against `llama-travel-web` `master`. Nothing here has been applied to the Llama repo yet.

## What the patch changes

New files:

| File | Purpose |
| --- | --- |
| `vendor/mrzen-precap-0.1.0.tgz` | The package, vendored so Vercel installs it with no registry or token |
| `src/core/holidayBySlug.ts` | The holiday page's slug lookup and review selection, moved out of the page so the chat route reads the same cached Tour Manager data |
| `src/core/precapTour.ts` | `buildLlamaPrecapTour`: the package's Tour Manager adapter with Llama's path, contact details, social links and reviews |
| `src/core/precapChatGuard.ts` | KV rate limit and Turnstile check for the chat, using the package's chat-pass helpers |
| `src/app/api/precap/chat/route.ts` | The chat endpoint: validates, guards, rebuilds the tour by slug and streams `streamPrecapAnswer` |
| `src/components/precap/HolidayPrecap.tsx` | Client wrapper that plugs Llama's Turnstile, Basin save and form tracking into `PrecapLauncher` |
| `src/theme/assets/scss/template/components/precap.scss` | Includes the package styles and maps `--precap-*` tokens to the Llama theme |

Changed files:

- `src/app/holidays/[slug]/page.tsx`: uses the shared lookup, builds the tour and renders `HolidayPrecap` when the tour has enough content.
- `src/lib/kvRest.ts`: adds `kvIncrementWindow` for the rate limit.
- `src/utils/structuredData/site.ts`: exports `ORGANIZATION_SAME_AS` for the social links.
- `src/theme/assets/scss/template.scss`: `@use`s the new partial.
- `package.json`, `yarn.lock`, `package-lock.json`: adds `@anthropic-ai/sdk` 1.13.0 and `@mrzen/precap` (both pinned exactly; `@babel/runtime` under the SDK is held at 7.29.17).

## Apply it

```bash
cd ~/workspace/github/mrzen/llama-travel-web
git switch -c feature/precap master
git apply --binary ~/workspace/github/preCap/integrations/llama/precap-llama.patch
```

Install with Yarn 1, as Vercel does, so the committed v1 `yarn.lock` is used as-is. A local Yarn 4 `yarn install` rewrites the whole lockfile to Berry format, which Vercel then ignores.

```bash
npx -y yarn@1.22.19 install --frozen-lockfile
```

If `master`'s lockfiles have changed since the patch was made, the lockfile hunks won't apply: apply the rest with `--exclude=yarn.lock --exclude=package-lock.json`, then regenerate both lockfiles with Yarn 1 and `npm install --package-lock-only`.

## Settings

| Variable | Where | Without it |
| --- | --- | --- |
| `ANTHROPIC_API_KEY` | Vercel (server) | The chat answers from built-in rules over the tour data |
| `TURNSTILE_SECRET_KEY` | Vercel (server) | No server-side bot check on the chat, only the KV rate limit (production only) |
| `NEXT_PUBLIC_PRECAP_BASIN_FORM` | Vercel (build) | "Email me this postcard" keeps the trip on the device and says nothing was sent |
| `PRECAP_CHAT_MODEL` | Vercel (server), optional | Uses the package default, `claude-opus-5-5` |

Analytics: one `precap` dataLayer event with `precap_action` (open, wizard_step, build, slide_view, extra_toggle, chat_open, chat_question, save, see_dates, finish, restart) and `tour_code`. Saved trips also fire the site's usual `form_submit_success` with form name "Precap". GTM needs triggers for these.

## Updating the package

In `preCap`, bump `version` in `package.json`, then:

```bash
npm test && npm run pack:vendor
```

Copy `.packs/mrzen-precap-<version>.tgz` into Llama's `vendor/`, point the `@mrzen/precap` dependency at it, remove the old tarball, and regenerate the lockfiles with Yarn 1 and npm as above.

## Rebuilding the patch

The patch was made by exporting `master` to a scratch folder, applying these changes there, checking them with `tsc`, ESLint, stylelint and `next build`, and running `git diff --binary`. Repeat that if the Llama side changes.
