import { ImageResponse } from "next/og";
import { estimatePrice, formatPrice, monthName, photoUrl } from "@mrzen/precap";
import { appUrl } from "@/lib/appUrl";
import { getShare, isShareFormat } from "@/lib/shares";
import { getTenant } from "@/lib/tenants/store";
// Types.
//
import type { ShareImageFormat } from "@/lib/shares";
import type { PrecapTour } from "@mrzen/precap";
// Main variables.
//
export const dynamic = "force-dynamic";
const SIZES: Record<ShareImageFormat, { width: number; height: number }> = {
  story: { width: 1080, height: 1920 },
  post: { width: 1080, height: 1350 },
  pin: { width: 1000, height: 1500 },
  og: { width: 1200, height: 630 },
};
const HEX = /^#[0-9a-f]{3,8}$/i;
const STRIPES = ["#c8282f", "#1f4e9c"];
// Functions.
//
const colour = function colour(value: string | undefined, fallback: string): string {
  return value && HEX.test(value.trim()) ? value.trim() : fallback;
};

/** A photo as a data URI, since Satori reads only JPEG and PNG and a slow CDN
 * should cost one photo, not the whole picture. */
const fetchPhoto = async function fetchPhoto(url: string | null): Promise<string | null> {
  if (!url) {
    return null;
  }

  try {
    // The demo's own photos are SVG on this app; anything remote must be JPEG or PNG.
    const absolute = new URL(url, appUrl()).href;
    const own = new URL(absolute).origin === new URL(appUrl()).origin;
    const res = await fetch(absolute, { headers: { Accept: "image/jpeg,image/png" }, signal: AbortSignal.timeout(5000) });
    const type = res.headers.get("content-type")?.split(";")[0]?.trim() ?? "";
    if (!res.ok || !(own ? /^image\/(jpeg|png|svg\+xml)$/ : /^image\/(jpeg|png)$/).test(type)) {
      return null;
    }

    const bytes = Buffer.from(await res.arrayBuffer());
    return bytes.length < 2_000_000 ? `data:${type};base64,${bytes.toString("base64")}` : null;
  } catch {
    return null;
  }
};

const pickPhotos = function pickPhotos(tour: PrecapTour, favourites: number[]): number[] {
  return (favourites.length ? favourites : tour.heroPhotos).filter((photo) => tour.photos[photo]).slice(0, 4);
};

/** A postcard-shaped picture of a shared trip, in the story, post, pin or
 * link-preview shape. Cached hard: the share is frozen, so it never changes. */
export async function GET(_request: Request, { params }: { params: Promise<{ id: string; format: string }> }) {
  const { id, format } = await params;
  const share = isShareFormat(format) ? await getShare(id) : null;
  if (!share || !isShareFormat(format)) {
    return new Response("Not found", { status: 404 });
  }

  const tenant = await getTenant(share.siteId);
  const { width, height } = SIZES[format];
  const { tour, snapshot } = share;
  const wide = format === "og";
  const u = width / 1080;
  const ink = colour(tenant?.theme.tokens.ink, "#003747");
  const accent = colour(tenant?.theme.tokens.accent, "#ebd334");
  const paper = colour(tenant?.theme.tokens.paper, "#f5f3f4");
  const price = estimatePrice(tour, snapshot.answers, snapshot.selected);
  const name = share.name.trim();
  const heading = `${name ? `${name}'s` : "A"} ${monthName(snapshot.answers.month)} trip`;
  const indexes = pickPhotos(tour, snapshot.favourites);
  const photos = await Promise.all(indexes.map((index) => fetchPhoto(photoUrl(tour, index, wide ? 480 : 640, wide ? 420 : 480))));
  const shown = photos.filter((photo): photo is string => Boolean(photo));
  const rows = shown.length === 1 ? [[shown[0]]] : shown.length === 3 ? [shown.slice(0, 2), [shown[2]]] : [shown.slice(0, 2), shown.slice(2, 4)].filter((row) => row.length);
  const gap = Math.round(10 * u);
  const frame = Math.round(wide ? 8 : 14 * u);
  const outer = wide ? 28 : Math.round(60 * u);
  const inner = wide ? 28 : Math.round(40 * u);
  const textHeight = wide ? 0 : Math.round(400 * u);
  // Satori has no grid and won't stretch images, so the rows are sized here.
  const collageHeight = height - 2 * outer - 4 * frame - 2 * inner - textHeight;
  const rowHeight = Math.floor((collageHeight - gap * (rows.length - 1)) / Math.max(1, rows.length));

  const collage = (
    <div style={{ display: "flex", flexDirection: "column", height: collageHeight, width: wide ? 520 : "100%", gap }}>
      {rows.map((row, at) => (
        <div key={at} style={{ display: "flex", height: rowHeight, gap }}>
          {row.map((src) => (
            // eslint-disable-next-line @next/next/no-img-element
            <img key={src.slice(-24)} src={src} alt="" style={{ flex: 1, minWidth: 0, height: rowHeight, objectFit: "cover", borderRadius: 6 }} />
          ))}
        </div>
      ))}
      {rows.length === 0 ? (
        <div style={{ display: "flex", flex: 1, background: `linear-gradient(135deg, ${ink}, ${accent})`, borderRadius: 6 }} />
      ) : null}
    </div>
  );

  const text = (
    <div style={{ display: "flex", flexDirection: "column", justifyContent: "flex-end", gap: Math.round(10 * u), color: ink, flex: wide ? 1 : "none", height: wide ? "100%" : textHeight, paddingLeft: wide ? 32 : 0 }}>
      <div style={{ display: "flex", fontSize: Math.round((wide ? 28 : 40) * (wide ? 1 : u)), fontStyle: "italic", opacity: 0.8 }}>{`Dear ${name || "me"},`}</div>
      <div style={{ display: "flex", fontSize: Math.round((wide ? 54 : 84) * (wide ? 1 : u)), fontWeight: 800, lineHeight: 1.05 }}>{heading}</div>
      <div style={{ display: "flex", fontSize: Math.round((wide ? 28 : 44) * (wide ? 1 : u)), lineHeight: 1.2 }}>{tour.name}</div>
      <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: 16, marginTop: Math.round(12 * u) }}>
        {price.total ? (
          <div style={{ display: "flex", padding: wide ? "6px 18px" : `${Math.round(10 * u)}px ${Math.round(30 * u)}px`, borderRadius: 999, whiteSpace: "nowrap", background: accent, fontSize: Math.round((wide ? 26 : 40) * (wide ? 1 : u)), fontWeight: 800 }}>
            {`From ${formatPrice(price.total)} pp`}
          </div>
        ) : null}
        <div style={{ display: "flex", fontSize: Math.round((wide ? 22 : 32) * (wide ? 1 : u)), opacity: 0.7 }}>
          {`${tour.days} days${tenant ? ` · ${tenant.name}` : ""}`}
        </div>
      </div>
    </div>
  );

  return new ImageResponse(
    (
      <div style={{ display: "flex", width: "100%", height: "100%", background: ink, padding: outer }}>
        <div style={{ display: "flex", flex: 1, background: STRIPES[0], padding: frame, borderRadius: 10 }}>
          <div style={{ display: "flex", flex: 1, background: STRIPES[1], padding: frame, borderRadius: 6 }}>
            <div
              style={{
                display: "flex",
                flex: 1,
                flexDirection: wide ? "row" : "column",
                background: paper,
                padding: inner,
              }}
            >
              {collage}
              {text}
            </div>
          </div>
        </div>
      </div>
    ),
    {
      width,
      height,
      headers: { "Cache-Control": "public, max-age=3600, s-maxage=604800, stale-while-revalidate=86400" },
    },
  );
}
