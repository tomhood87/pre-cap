import "@/app/admin/admin.css";
import "@/app/ui/precap.scss";
import Link from "next/link";
import { notFound } from "next/navigation";
import { estimatePrice, findExcursion, formatPrice, monthLabel, photoUrl } from "@mrzen/precap";
import { PlayShared } from "./PlayShared";
import { Shell } from "@/app/ui/Shell";
import { appUrl } from "@/lib/appUrl";
import { mailConfigured } from "@/lib/mail";
import { getShare, sharingAvailable } from "@/lib/shares";
import { getTenant, toOrigin, tourPath } from "@/lib/tenants/store";
import { themeCss, themeFontsUrl } from "@/lib/theme";
import { meter } from "@/lib/usage";
// Types.
//
import type { Metadata } from "next";
// Properties.
//
type PageProps = { params: Promise<{ id: string }> };
// Main variables.
//
export const dynamic = "force-dynamic";
// Functions.
//
export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const share = await getShare((await params).id);
  if (!share) {
    return { title: "Precap", robots: { index: false } };
  }

  const owner = share.name ? `${share.name}'s` : "A";
  const title = `${owner} ${monthLabel(share.snapshot.answers.month)} trip: ${share.tour.name}`;
  const image = `${appUrl()}/t/${share.id}/image/og`;
  return {
    title,
    description: `Play ${owner === "A" ? "this" : owner} trip day by day, with the choices they made.`,
    robots: { index: false, follow: false },
    openGraph: { title, images: [{ url: image, width: 1200, height: 630 }] },
    twitter: { card: "summary_large_image", title, images: [image] },
  };
}

/**
 * A visitor's shared trip: a frozen copy of the tour and their choices,
 * playable by anyone with the link, without signing up. No contact details are
 * stored with it; prices are what they saw on the day they shared.
 */
export default async function SharedTripPage({ params }: PageProps) {
  const share = await getShare((await params).id, { touch: true });
  const tenant = share ? await getTenant(share.siteId) : null;
  if (!share || !tenant) {
    notFound();
  }

  void meter(tenant, "shared_open");
  const { tour, snapshot } = share;
  const { answers } = snapshot;
  const owner = share.name ? `${share.name}'s` : "A friend's";
  const hero = photoUrl(tour, snapshot.favourites[0] ?? tour.heroPhotos[0] ?? 0, 1920, 900);
  const price = estimatePrice(tour, answers, snapshot.selected);
  const extras = snapshot.selected.map((id) => findExcursion(tour, id)?.name).filter(Boolean) as string[];
  const upgrade = tour.upgrades.find((entry) => entry.id === answers.hotels);
  const origins = tenant.origins.map(toOrigin).filter(Boolean);
  const origin = origins.find((value) => value.startsWith("https://") && !value.includes("localhost")) ?? origins[0];
  const pageUrl = origin ? `${origin}${tourPath(tenant, share.slug)}` : null;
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
            <span className="eyebrow">A postcard from the future</span>
            <h1>
              {owner} {monthLabel(answers.month)} trip
            </h1>
            <p>
              {tour.name} · {tour.days} days{price.total ? ` · from ${formatPrice(price.total)} per person` : ""}
            </p>
            <div className="row">
              <PlayShared
                tour={tour}
                snapshot={snapshot}
                tenantId={tenant.id}
                pageUrl={pageUrl}
                chatEnabled={tenant.chat.enabled}
                saveEnabled={tenant.leads.kind !== "none"}
                bookingSectionId={tenant.booking.sectionId ?? null}
                turnstileSiteKey={process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY?.trim() || null}
                operator={tenant.name}
                shareEnabled={sharingAvailable()}
                emailEnabled={mailConfigured()}
                label={`Play ${owner} trip`}
              />
              <Link className="btn btn--ghost" href={`/p/${tenant.id}/${share.slug}`}>
                Plan my own
              </Link>
            </div>
          </div>
        </section>
      }
    >
      {fontsUrl ? <link rel="stylesheet" href={fontsUrl} /> : null}
      {css ? <style>{css}</style> : null}
      <section className="panel">
        <span className="eyebrow">What they picked</span>
        <h2>{tour.name}</h2>
        <ul className="list">
          <li>{monthLabel(answers.month)} departure</li>
          <li>Hotels: {upgrade ? upgrade.name : "standard, included"}</li>
          {extras.length ? <li>Extras: {extras.join(", ")}</li> : null}
          {price.total ? <li>Estimate: {formatPrice(price.total)} per person, flights from the UK included</li> : null}
        </ul>
      </section>
      <p className="hint">
        Shared {share.createdAt.toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" })} with{" "}
        <Link href="/">Precap</Link>. Prices are estimates from that day; see {tenant.name} for live prices and availability.
      </p>
    </Shell>
  );
}
