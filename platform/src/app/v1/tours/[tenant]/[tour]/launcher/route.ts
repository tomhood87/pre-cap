import { photoUrl } from "@mrzen/precap";
import { jsonError } from "@/lib/cors";
import { getTenant } from "@/lib/tenants/store";
import { loadTour } from "@/lib/tours";

/**
 * What the loader needs to draw its button, and nothing more: whether the
 * tour is good enough for a story, its name, a thumbnail and the labels.
 * Public and cacheable, so any page may call it (the loader runs on the
 * tenant's site); the explorer itself only frames on allowed origins.
 */
export async function GET(_request: Request, { params }: { params: Promise<{ tenant: string; tour: string }> }) {
  const { tenant: tenantId, tour: slug } = await params;
  const tenant = await getTenant(tenantId);
  const headers = { "Access-Control-Allow-Origin": "*" };
  if (!tenant) {
    return jsonError("Unknown site.", 404, headers);
  }

  const result = await loadTour(tenant, slug);
  if (!result.ok) {
    return jsonError(result.error, result.status, headers);
  }

  const { tour, ready } = result;
  return Response.json(
    {
      ready,
      name: tour.name,
      code: tour.code,
      thumbnail: photoUrl(tour, tour.heroPhotos[0] ?? 0, 112, 112),
      labels: {
        title: tenant.labels.title ?? "Get inspired",
        subtitle: tenant.labels.subtitle ?? "Your trip tells a story",
        tip: tenant.labels.tip ?? "See this trip as a story, built from your answers.",
      },
      theme: {
        ink: tenant.theme.tokens.ink ?? null,
        accent: tenant.theme.tokens.accent ?? null,
        radius: tenant.theme.tokens["launcher-radius"] ?? null,
      },
    },
    { headers: { ...headers, "Cache-Control": "public, s-maxage=300, stale-while-revalidate=3600" } },
  );
}
