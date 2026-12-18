import { notFound } from "next/navigation";
import { getTenant, isAllowedOrigin, toOrigin } from "@/lib/tenants/store";
import { themeCss, themeFontsUrl } from "@/lib/theme";
import { mailConfigured } from "@/lib/mail";
import { sharingAvailable } from "@/lib/shares";
import { loadTour } from "@/lib/tours";
import { meter } from "@/lib/usage";
// Types.
//
import type { Metadata } from "next";
// Components.
//
import { EmbedExplorer } from "./EmbedExplorer";
// Properties.
//
type EmbedPageProps = {
  params: Promise<{ tenant: string; tour: string }>;
  searchParams: Promise<{ page?: string | string[] }>;
};
// Main variables.
//
export const dynamic = "force-dynamic";

export const metadata: Metadata = { title: "Precap" };
// Functions.
//
/**
 * The explorer, full screen, for the loader's iframe. `?page=` is the tour
 * page on the tenant's site; it is only trusted when its origin is one of the
 * tenant's, and only for links and messages, never for the tour data.
 */
export default async function EmbedPage({ params, searchParams }: EmbedPageProps) {
  const { tenant: tenantId, tour: slug } = await params;
  const tenant = await getTenant(tenantId);
  if (!tenant) {
    notFound();
  }

  const rawPage = (await searchParams).page;
  const page = typeof rawPage === "string" && isAllowedOrigin(tenant, rawPage) ? rawPage.slice(0, 2000) : null;
  const result = await loadTour(tenant, slug);

  if (!result.ok || !result.ready) {
    return (
      <p className="precap-embed__message">{result.ok ? "This tour can't be shown as a story yet." : result.error}</p>
    );
  }

  void meter(tenant, "open");
  const css = themeCss(tenant);
  const fontsUrl = themeFontsUrl(tenant);

  return (
    <>
      {fontsUrl ? <link rel="stylesheet" href={fontsUrl} /> : null}
      {css ? <style>{css}</style> : null}
      <EmbedExplorer
        tour={result.tour}
        tenantId={tenant.id}
        pageUrl={page}
        parentOrigin={page ? toOrigin(page) : null}
        chatEnabled={tenant.chat.enabled}
        saveEnabled={tenant.leads.kind !== "none"}
        bookingSectionId={tenant.booking.sectionId ?? null}
        turnstileSiteKey={process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY?.trim() || null}
        operator={tenant.name}
        shareEnabled={sharingAvailable()}
        emailEnabled={mailConfigured()}
      />
    </>
  );
}
