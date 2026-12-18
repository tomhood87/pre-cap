import { notFound } from "next/navigation";
import { estimatePrice, findExcursion, formatPrice, monthName, photoUrl } from "@mrzen/precap";
import { ReelDownload } from "./ReelDownload";
import { getShare } from "@/lib/shares";
import { getTenant, toOrigin, tourPath } from "@/lib/tenants/store";
import { themeCss, themeFontsUrl } from "@/lib/theme";
// Types.
//
import type { Metadata } from "next";
import type { CSSProperties } from "react";
import type { ReelFrame } from "./ReelDownload";
// Properties.
//
type PageProps = { params: Promise<{ id: string }> };
// Main variables.
//
export const dynamic = "force-dynamic";
const SECONDS = 4.5;
const HEX = /^#[0-9a-f]{3,8}$/i;
// Functions.
//
export const metadata: Metadata = { title: "Trip reel", robots: { index: false, follow: false } };

/**
 * The flat version of a shared trip: a self-playing, looping reel with no
 * interaction, built from the sharer's choices. Pure HTML and CSS (no script),
 * so it loads fast, plays anywhere and can be screen-recorded or embedded. The
 * last card links to the operator's tour page.
 */
export default async function TripReelPage({ params }: PageProps) {
  const { id } = await params;
  const share = await getShare(id);
  const tenant = share ? await getTenant(share.siteId) : null;
  if (!share || !tenant) {
    notFound();
  }

  const { tour, snapshot } = share;
  const { answers } = snapshot;
  const price = estimatePrice(tour, answers, snapshot.selected);
  const owner = share.name ? `${share.name}'s` : "A";
  const month = monthName(answers.month);
  const bg = (index: number | undefined) => {
    const url = photoUrl(tour, index ?? tour.heroPhotos[0] ?? 0, 900, 1600);
    return url ? `url("${url}")` : "linear-gradient(160deg, var(--precap-ink, #003747), var(--precap-ink-light, #00647f))";
  };

  // Up to three days, spread across the trip, that have a photo.
  const withPhotos = tour.itinerary.filter((day) => day.photos.length);
  const picks = [0, 0.45, 0.9]
    .map((at) => withPhotos[Math.floor(at * (withPhotos.length - 1))])
    .filter((day, at, all): day is NonNullable<typeof day> => Boolean(day) && all.indexOf(day) === at);
  const extras = snapshot.selected.map((extra) => findExcursion(tour, extra)?.name).filter(Boolean) as string[];
  const upgrade = tour.upgrades.find((entry) => entry.id === answers.hotels);
  const places = tour.places.filter((place) => !place.optional).slice(0, 7);
  const origins = tenant.origins.map(toOrigin).filter(Boolean);
  const origin = origins.find((value) => value.startsWith("https://") && !value.includes("localhost")) ?? origins[0];
  const tourPage = origin ? `${origin}${tourPath(tenant, share.slug)}` : `/p/${tenant.id}/${share.slug}`;

  const slides: Array<{ key: string; photo: number | undefined; body: React.ReactNode; frame: Omit<ReelFrame, "photo"> }> = [
    {
      key: "intro",
      frame: { eyebrow: `Dear ${share.name || "me"},`, title: `${owner} ${month} trip`, lines: [tour.name] },
      photo: snapshot.favourites[0],
      body: (
        <>
          <small>Dear {share.name || "me"},</small>
          <h1>
            {owner} {month} trip
          </h1>
          <p>{tour.name}</p>
        </>
      ),
    },
    {
      key: "route",
      frame: { eyebrow: `${tour.days} days`, title: "The route", lines: places.map((place) => place.name) },
      photo: snapshot.favourites[1] ?? tour.heroPhotos[1],
      body: (
        <>
          <small>{tour.days} days</small>
          <h2>The route</h2>
          <ol>
            {places.map((place, at) => (
              <li key={place.id} style={{ "--i": at } as CSSProperties}>
                {place.name}
              </li>
            ))}
          </ol>
        </>
      ),
    },
    ...picks.map((day) => ({
      key: `day-${day.start}`,
      frame: { eyebrow: day.start === day.end ? `Day ${day.start}` : `Days ${day.start}–${day.end}`, title: day.title, lines: [] },
      photo: day.photos[0],
      body: (
        <>
          <small>{day.start === day.end ? `Day ${day.start}` : `Days ${day.start}–${day.end}`}</small>
          <h2>{day.title}</h2>
        </>
      ),
    })),
    {
      key: "picks",
      frame: {
        eyebrow: `What ${share.name || "they"} picked`,
        title: `${month} departure`,
        lines: [upgrade ? upgrade.name : "Standard hotels, included", ...extras.slice(0, 4).map((name) => `+ ${name}`)],
      },
      photo: snapshot.favourites[2] ?? tour.heroPhotos[2],
      body: (
        <>
          <small>What {share.name || "they"} picked</small>
          <h2>{month} departure</h2>
          <ul>
            <li>{upgrade ? upgrade.name : "Standard hotels, included"}</li>
            {extras.slice(0, 4).map((name) => (
              <li key={name}>+ {name}</li>
            ))}
          </ul>
        </>
      ),
    },
    {
      key: "end",
      frame: {
        eyebrow: tenant.name,
        title: price.total ? `From ${formatPrice(price.total)} pp` : tour.name,
        lines: ["Estimate for this trip, flights included."],
        cta: "See the tour",
      },
      photo: snapshot.favourites[3] ?? tour.heroPhotos[0],
      body: (
        <>
          <small>{tenant.name}</small>
          <h2>{price.total ? `From ${formatPrice(price.total)} pp` : tour.name}</h2>
          <p>Estimate for this trip, flights included.</p>
          <a href={tourPage} className="cta">
            See the tour
          </a>
          <a href={`/t/${share.id}`} className="again">
            Play {owner} trip
          </a>
        </>
      ),
    },
  ];

  const frames: ReelFrame[] = slides.map((slide) => ({
    ...slide.frame,
    photo: [slide.photo ?? tour.heroPhotos[0] ?? 0].filter((index) => tour.photos[index])[0] ?? null,
  }));
  const colourOf = (value: string | undefined, fallback: string) => (value && HEX.test(value.trim()) ? value.trim() : fallback);
  const total = slides.length * SECONDS;
  const step = 100 / slides.length;
  const css = `
.reel-wrap{position:fixed;inset:0;display:grid;place-items:center;background:#0b0f1a;font-family:var(--precap-body,system-ui,sans-serif)}
.reel{position:relative;overflow:hidden;height:min(100vh,calc(100vw*16/9));aspect-ratio:9/16;background:var(--precap-ink,#003747);color:#fff}
.reel-slide{position:absolute;inset:0;display:flex;flex-direction:column;justify-content:flex-end;gap:10px;padding:9% 8% 22%;opacity:0;animation:fade ${total}s infinite both}
.reel-slide .photo{position:absolute;inset:0;background-size:cover;background-position:center;animation:zoom ${total}s infinite both}
.reel-slide::before{content:"";position:absolute;inset:0;z-index:1;background:linear-gradient(180deg,rgb(0 0 0/25%),rgb(0 0 0/10%) 35%,rgb(0 0 0/78%))}
.reel-slide>*:not(.photo){position:relative;z-index:2}
.reel h1,.reel h2{margin:0;font-family:var(--precap-display,Georgia,serif);font-size:clamp(28px,9cqw,54px);line-height:1.05}
.reel h1{font-size:clamp(34px,11cqw,64px)}
.reel small{font-size:clamp(12px,3.6cqw,18px);letter-spacing:.1em;text-transform:uppercase;opacity:.85}
.reel p{margin:0;font-size:clamp(14px,4.4cqw,22px);opacity:.92}
.reel ol,.reel ul{margin:6px 0 0;padding:0;list-style:none;font-size:clamp(15px,4.8cqw,24px);display:grid;gap:6px}
.reel li{opacity:0;animation:rise .6s both;animation-delay:calc(var(--i,0)*.25s + .5s)}
.reel ul li{animation:none;opacity:.95}
.reel a{pointer-events:auto}
.cta{align-self:flex-start;margin-top:8px;padding:12px 26px;border-radius:999px;background:var(--precap-accent,#ebd334);color:var(--precap-ink,#003747);font-weight:800;text-decoration:none}
.again{color:#fff;font-size:14px;opacity:.85}
.bars{position:absolute;z-index:5;top:10px;left:10px;right:10px;display:flex;gap:4px}
.bars i{flex:1;height:3px;border-radius:2px;background:rgb(255 255 255/30%);overflow:hidden}
.bars b{display:block;height:100%;background:#fff;transform-origin:left;transform:scaleX(0);animation:bar ${total}s linear infinite both}
.foot{position:absolute;z-index:5;left:0;right:0;bottom:0;padding:14px;text-align:center;font-size:12px;color:#fff;opacity:.75}
.foot a{color:#fff}
.reel-dl{position:fixed;z-index:10;top:12px;right:12px;display:grid;gap:6px;justify-items:end;font-family:system-ui,sans-serif}
.reel-dl button{padding:10px 18px;border:0;border-radius:999px;background:var(--precap-accent,#ebd334);color:var(--precap-ink,#003747);font-weight:800;font-size:14px;cursor:pointer}
.reel-dl button:disabled{opacity:.7;cursor:progress}
.reel-dl small{max-width:220px;padding:4px 10px;border-radius:8px;background:rgb(0 0 0/60%);color:#fff;font-size:12px;text-align:right}
@keyframes fade{0%{opacity:0}1.5%{opacity:1}${(step - 1.5).toFixed(2)}%{opacity:1}${step.toFixed(2)}%{opacity:0}100%{opacity:0}}
@keyframes zoom{0%{transform:scale(1)}${step.toFixed(2)}%{transform:scale(1.12)}100%{transform:scale(1.12)}}
@keyframes bar{0%{transform:scaleX(0)}${step.toFixed(2)}%{transform:scaleX(1)}${step.toFixed(2)}%{transform:scaleX(0)}100%{transform:scaleX(0)}}
@keyframes rise{from{opacity:0;transform:translateY(10px)}to{opacity:1;transform:none}}
@media(prefers-reduced-motion:reduce){.reel-slide .photo{animation:none}.reel li{animation:none;opacity:1}}
.reel{container-type:inline-size}`;
  // Slide `at` plays during its own slice of the loop.
  const delay = (at: number) => `${at * SECONDS}s`;

  return (
    <div className="reel-wrap precap">
      {themeFontsUrl(tenant) ? <link rel="stylesheet" href={themeFontsUrl(tenant) as string} /> : null}
      <style>{themeCss(tenant)}</style>
      <style>{css}</style>
      <ReelDownload
        shareId={share.id}
        fileName={`${tour.slug}-trip`}
        frames={frames}
        seconds={SECONDS}
        ink={colourOf(tenant.theme.tokens.ink, "#003747")}
        accent={colourOf(tenant.theme.tokens.accent, "#ebd334")}
        footer={`See the tour on ${tenant.name}`}
      />
      <div className="reel" role="img" aria-label={`${owner} ${month} trip: ${tour.name}. A looping slideshow; the tour page link is on the last card.`}>
        <div className="bars" aria-hidden="true">
          {slides.map((slide, at) => (
            <i key={slide.key}>
              <b style={{ animationDelay: delay(at) }} />
            </i>
          ))}
        </div>
        {slides.map((slide, at) => (
          <section key={slide.key} className="reel-slide" style={{ animationDelay: delay(at) }}>
            <div className="photo" style={{ backgroundImage: bg(slide.photo), animationDelay: delay(at) }} />
            {slide.body}
          </section>
        ))}
        <div className="foot">
          <a href={tourPage}>See the tour on {tenant.name}</a>
        </div>
      </div>
    </div>
  );
}
