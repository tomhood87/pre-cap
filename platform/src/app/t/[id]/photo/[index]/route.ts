import { photoUrl } from "@mrzen/precap";
import { appUrl } from "@/lib/appUrl";
import { getShare } from "@/lib/shares";
// Main variables.
//
export const dynamic = "force-dynamic";
const MAX_BYTES = 4_000_000;
// Functions.
//
/** One photo of a shared trip, served from this origin so the reel's video
 * maker can draw it on a canvas (the photo CDN sends no CORS headers). Only
 * photos of that share's own tour can be asked for, at one fixed size. */
export async function GET(_request: Request, { params }: { params: Promise<{ id: string; index: string }> }) {
  const { id, index } = await params;
  const share = await getShare(id);
  const at = /^\d{1,3}$/.test(index) ? Number(index) : -1;
  const source = share && share.tour.photos[at] ? photoUrl(share.tour, at, 720, 1280) : null;
  if (!source) {
    return new Response("Not found", { status: 404 });
  }

  try {
    const url = new URL(source, appUrl());
    if (url.protocol !== "https:" && url.origin !== new URL(appUrl()).origin) {
      return new Response("Not found", { status: 404 });
    }

    const res = await fetch(url, { signal: AbortSignal.timeout(8000) });
    const type = res.headers.get("content-type")?.split(";")[0]?.trim() ?? "";
    const bytes = res.ok && /^image\/(jpeg|png|webp|svg\+xml)$/.test(type) ? await res.arrayBuffer() : null;
    if (!bytes || bytes.byteLength > MAX_BYTES) {
      return new Response("Not found", { status: 404 });
    }

    return new Response(bytes, {
      headers: {
        "Content-Type": type,
        "Cache-Control": "public, max-age=3600, s-maxage=86400",
        "Content-Security-Policy": "default-src 'none'; style-src 'unsafe-inline'",
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch {
    return new Response("Not found", { status: 404 });
  }
}
