import "server-only";

import { displayName } from "./mailText";
// Types.
//
type Mail = { from: string; to: string; replyTo: string; subject: string; html: string; text: string };
// Main variables.
//
const RESEND_URL = "https://api.resend.com/emails";
const TIMEOUT_MS = 10_000;
// Functions.
//
/** Email goes through Resend when `RESEND_API_KEY` and `PRECAP_EMAIL_FROM`
 * (a verified sender, e.g. `hello@precap.example`) are both set. */
export const mailConfigured = function mailConfigured(): boolean {
  return Boolean(process.env.RESEND_API_KEY?.trim() && senderAddress());
};

const senderAddress = function senderAddress(): string {
  const value = process.env.PRECAP_EMAIL_FROM?.trim() ?? "";
  return /^[^\s<>@"]+@[^\s<>@"]+\.[^\s<>@"]+$/.test(value) ? value : (/<([^\s<>@"]+@[^\s<>@"]+\.[^\s<>@"]+)>/.exec(value)?.[1] ?? "");
};

/** `Tom via Altura Journeys <hello@…>`: sent from our own verified address,
 * never the sharer's, with their address as the reply-to. */
export const fromHeader = function fromHeader(label: string): string {
  const name = displayName(label);
  return name ? `${name} <${senderAddress()}>` : senderAddress();
};

/** Sends one email. True when Resend accepted it. */
export const sendMail = async function sendMail(mail: Mail): Promise<boolean> {
  const key = process.env.RESEND_API_KEY?.trim();
  if (!key) {
    return false;
  }

  try {
    const res = await fetch(RESEND_URL, {
      method: "POST",
      headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        from: mail.from,
        to: [mail.to],
        reply_to: mail.replyTo,
        subject: mail.subject,
        html: mail.html,
        text: mail.text,
      }),
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    if (!res.ok) {
      console.error(`[precap] Resend rejected an email: HTTP ${res.status}`);
    }
    return res.ok;
  } catch (error) {
    console.error("[precap] Email send failed", error);
    return false;
  }
};
