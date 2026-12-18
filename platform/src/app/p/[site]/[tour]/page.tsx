import "@/app/admin/admin.css";
import "@/app/ui/precap.scss";
import Link from "next/link";
import { notFound } from "next/navigation";
import { photoUrl } from "@mrzen/precap";
import { PrecapPage } from "./PrecapPage";
import { Shell } from "@/app/ui/Shell";
import { getTenant, toOrigin, tourPath } from "@/lib/tenants/store";
import { themeCss, themeFontsUrl } from "@/lib/theme";
import { mailConfigured } from "@/lib/mail";
import { sharingAvailable } from "@/lib/shares";
import { loadTour } from "@/lib/tours";
import { meter } from "@/lib/usage";
// Types.
//
import type { Metadata } from "next";
import type { Tenant } from "@/lib/tenants/types";
// Properties.
//
type PageProps = { params: Promise<{ site: string; tour: string }> };
// Main variables.
//
export const dynamic = "force-dynamic";
// Functions.
//
/** The tour page on the operator's own site: its first public https origin. */
const sitePageUrl = function sitePageUrl(tenant: Tenant, slug: string): string | null {
  const origins = tenant.origins.map(toOrigin).filter(Boolean);
  const origin = origins.find((value) => value.startsWith("https://") && !value.includes("localhost")) ?? origins[0];
  return origin ? `${origin}${tourPath(tenant, slug)}` : null;
};

const load = async function load(params: PageProps["params"]) {
  const { site, tour: slug } = await params;
  const tenant = await getTenant(site);
  const result = tenant ? await loadTour(tenant, slug) : null;
  return tenant && result?.ok && result.ready ? { tenant, tour: result.tour, slug: slug.toLowerCase() } : null;
};

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const loaded = await load(params);
  if (!loaded) {
    return { title: "Precap", robots: { index: false } };
  }

  const image = photoUrl(loaded.tour, loaded.tour.heroPhotos[0] ?? 0, 1200, 630);
  const title = `${loaded.tour.name} | ${loaded.tenant.name}`;
  return {
    title,
    description: `Explore ${loaded.tour.name} day by day, with your own choices and a running price.`,
    robots: { index: false, follow: false },
    openGraph: { title, images: image ? [{ url: image, width: 1200, height: 630 }] : undefined },
  };
}

/**
 * A shareable Precap for one tour, served from its snapshot: for sharing a
 * story before the snippet is on the site, and for showing it off.
 */
export default async function PrecapUrlPage({ params }: PageProps) {
  const loaded = await load(params);
  if (!loaded) {
    notFound();
  }

  const { tenant, tour, slug } = loaded;
  void meter(tenant, "open");
  const pageUrl = sitePageUrl(tenant, slug);
  const hero = photoUrl(tour, tour.heroPhotos[0] ?? 0, 1920, 900);
  const lowest = tour.departures.reduce<number | null>((min, departure) => (min === null || departure.price < min ? departure.price : min), null);
  const css = themeCss(tenant);
  const fontsUrl = themeFontsUrl(tenant);

  return (
    <Shell
      nav={pageUrl ? <a href={pageUrl}>{tenant.name}</a> : <span>{tenant.name}</span>}
      hero={
        <section
          className="hero"
          style={
            hero
              ? { backgroundImage: `linear-gradient(180deg, rgb(13 19 34 / 35%), rgb(13 19 34 / 80%)), url("${hero}")`, backgroundSize: "cover", backgroundPosition: "center" }
              : undefined
          }
        >
          <div className="hero__inner" style={{ paddingTop: 120 }}>
            <span className="eyebrow">{tenant.name}</span>
            <h1>{tour.name}</h1>
            <p>
              {[tour.days ? `${tour.days} days` : null, tour.places.length ? tour.places.map((place) => place.name).slice(0, 4).join(" · ") : null, lowest ? `from £${lowest.toLocaleString("en-GB")} per person` : null]
                .filter(Boolean)
                .join("  ·  ")}
            </p>
            <div className="row">
              <PrecapPage
                tour={tour}
                tenantId={tenant.id}
                pageUrl={pageUrl}
                chatEnabled={tenant.chat.enabled}
                saveEnabled={tenant.leads.kind !== "none"}
                bookingSectionId={tenant.booking.sectionId ?? null}
                turnstileSiteKey={process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY?.trim() || null}
                operator={tenant.name}
                shareEnabled={sharingAvailable()}
                emailEnabled={mailConfigured()}
                label={tenant.labels.title ? `${tenant.labels.title}: open the story` : "Open the story"}
              />
              {pageUrl ? (
                <a className="btn btn--ghost" href={pageUrl}>
                  See dates and book
                </a>
              ) : null}
            </div>
          </div>
        </section>
      }
    >
      {fontsUrl ? <link rel="stylesheet" href={fontsUrl} /> : null}
      {css ? <style>{css}</style> : null}
      {tour.highlights.length ? (
        <section className="panel">
          <span className="eyebrow">Highlights</span>
          <h2>Why people love this trip</h2>
          <ul className="list">
            {tour.highlights.map((highlight) => (
              <li key={highlight}>{highlight}</li>
            ))}
          </ul>
        </section>
      ) : null}
      <section className="panel">
        <span className="eyebrow">Day by day</span>
        <h2>The route</h2>
        <ul className="list">
          {tour.itinerary.map((day) => (
            <li key={`${day.start}-${day.title}`}>
              <span>
                <strong>{day.start === day.end ? `Day ${day.start}` : `Days ${day.start}–${day.end}`}</strong> · {day.title}
              </span>
            </li>
          ))}
        </ul>
      </section>
      <p className="hint">
        Made with <Link href="/">Precap</Link>. Prices are estimates; see the operator&apos;s page for live prices and availability.
      </p>
    </Shell>
  );
}
