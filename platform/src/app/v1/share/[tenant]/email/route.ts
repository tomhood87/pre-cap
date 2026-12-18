import { isValidChatPass } from "@mrzen/precap/server";
import { corsHeaders, jsonError } from "@/lib/cors";
import { turnstileSecret, visitorKey } from "@/lib/guard";
import { incrementWindow } from "@/lib/kv";
import { fromHeader, mailConfigured, sendMail } from "@/lib/mail";
import { escapeHtml, oneLine } from "@/lib/mailText";
import { getShare, shareLinks } from "@/lib/shares";
import { getTenant } from "@/lib/tenants/store";
import { meter } from "@/lib/usage";
// Main variables.
//
export const dynamic = "force-dynamic";
const MAX_FRIENDS = 5;
const EMAIL = /^[^\s@]{1,64}@[^\s@]{1,190}\.[^\s@]{2,}$/;
const DAY_SECONDS = 24 * 60 * 60;
const PER_SHARE_PER_DAY = 3;
const PER_VISITOR_PER_DAY = 10;
const SHARE_EMAIL_WINDOW_MS = 24 * 60 * 60 * 1000;
// Functions.
//
const text = function text(value: unknown, max: number): string {
  return typeof value === "string" ? value.trim().slice(0, max) : "";
};

/** Emails a hosted trip link to up to five friends, one email each (they never
 * see each other), from Precap's own sender with the sharer as reply-to.
 * Precap keeps no copy of the addresses. */
export async function POST(request: Request, { params }: { params: Promise<{ tenant: string }> }) {
  const tenant = await getTenant((await params).tenant);
  const cors = corsHeaders(tenant, request);
  if (!tenant || !mailConfigured()) {
    return jsonError("Emailing isn't switched on here.", 404, cors);
  }

  const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
  const share = await getShare(text(body?.id, 32));
  if (!share || share.siteId !== tenant.id || Date.now() - share.createdAt.getTime() > SHARE_EMAIL_WINDOW_MS) {
    return jsonError("That trip link has expired. Please make a new one.", 404, cors);
  }

  // The pass proves the visitor passed the bot check when the link was made.
  const secret = turnstileSecret();
  if (secret && !isValidChatPass(text(body?.pass, 400), `${tenant.id}:${share.slug}`, secret)) {
    return jsonError("Please complete the check and try again.", 403, cors);
  }

  const to = [...new Set((Array.isArray(body?.to) ? body.to : []).map((entry) => text(entry, 254).toLowerCase()))].filter(Boolean);
  const replyTo = text(body?.replyTo, 254).toLowerCase();
  if (to.length === 0 || to.length > MAX_FRIENDS || !to.every((entry) => EMAIL.test(entry)) || !EMAIL.test(replyTo)) {
    return jsonError("Check the email addresses and try again.", 400, cors);
  }

  try {
    const [perShare, perVisitor] = await Promise.all([
      incrementWindow(`precap:${tenant.id}:shareemail:share:${share.id}`, DAY_SECONDS),
      incrementWindow(`precap:${tenant.id}:shareemail:day:${visitorKey(request)}`, DAY_SECONDS),
    ]);
    if (perShare > PER_SHARE_PER_DAY || perVisitor > PER_VISITOR_PER_DAY) {
      return jsonError("Too many emails for now. Please try again later.", 429, cors);
    }
  } catch (error) {
    console.error("[precap] Email rate limit unavailable", error);
  }

  const sharer = share.name || "A friend";
  const message = oneLine(text(body?.message, 400)) || `Look what I'm planning: ${share.tour.name}. Fancy it?`;
  const { url } = shareLinks(share.id);
  const subject = oneLine(`${sharer} wants to show you a trip: ${share.tour.name}`).slice(0, 150);
  const footer = `Sent by ${tenant.name} on ${sharer}'s behalf. They won't email you again unless you reply.`;
  const html = `<!doctype html><html><body style="margin:0;padding:24px;background:#f5f3f4;font-family:system-ui,sans-serif;color:#003747">
<div style="max-width:520px;margin:0 auto;background:#fff;border-radius:12px;padding:24px">
<p style="font-size:16px;line-height:1.5;margin:0 0 16px">${escapeHtml(message)}</p>
<p style="font-size:20px;font-weight:700;margin:0 0 4px">${escapeHtml(share.tour.name)}</p>
<p style="margin:0 0 20px;color:#555">${escapeHtml(`${sharer}'s trip, ${share.tour.days} days`)}</p>
<p style="margin:0 0 24px"><a href="${escapeHtml(url)}" style="display:inline-block;background:#ebd334;color:#003747;font-weight:700;text-decoration:none;padding:12px 24px;border-radius:999px">Play ${escapeHtml(sharer)}'s trip</a></p>
<p style="font-size:12px;color:#777;margin:0">${escapeHtml(footer)}</p>
</div></body></html>`;
  const plain = `${message}\n\n${share.tour.name}\nPlay ${sharer}'s trip: ${url}\n\n${footer}`;

  const sent = await Promise.all(
    to.map((address) =>
      sendMail({ from: fromHeader(`${sharer} via ${tenant.name}`), to: address, replyTo, subject, html, text: plain }),
    ),
  );
  if (!sent.some(Boolean)) {
    return jsonError("That didn't send. Please try again.", 502, cors);
  }

  void meter(tenant, "share_email", sent.filter(Boolean).length);
  return Response.json({ ok: true, sent: sent.filter(Boolean).length }, { headers: { ...cors, "Cache-Control": "no-store" } });
}

export async function OPTIONS(request: Request, { params }: { params: Promise<{ tenant: string }> }) {
  const tenant = await getTenant((await params).tenant);
  return new Response(null, { status: 204, headers: corsHeaders(tenant, request) });
}
