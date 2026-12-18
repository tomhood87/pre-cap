import "server-only";

import { createHash } from "node:crypto";
import { issueChatPass, isValidChatPass, verifyTurnstileToken } from "@mrzen/precap/server";
import { incrementWindow, monthKey } from "./kv";
import { meter, monthTotal } from "./usage";
// Types.
//
import type { Tenant } from "./tenants/types";
// Properties.
//
export type GuardResult =
  | { ok: true; pass: string | null }
  | { ok: false; status: 403 | 429; error: string };
// Main variables.
//
const BURST_LIMIT = 12;
const BURST_SECONDS = 10 * 60;
const DAY_SECONDS = 24 * 60 * 60;
const MONTH_SECONDS = 32 * DAY_SECONDS;
// Functions.
//
export const turnstileSecret = function turnstileSecret(): string {
  return process.env.TURNSTILE_SECRET_KEY?.trim() ?? "";
};

/** First address in `x-forwarded-for`, as Vercel sets it. */
export const clientIp = function clientIp(request: Request): string | null {
  return request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || request.headers.get("x-real-ip");
};

/** A hashed visitor key: rate limits never store an IP address. */
export const visitorKey = function visitorKey(request: Request): string {
  return createHash("sha256")
    .update(clientIp(request) ?? "unknown")
    .digest("hex")
    .slice(0, 32);
};

/**
 * Rate limits per visitor (a 10-minute burst and the tenant's daily cap),
 * then the bot check: a solved Turnstile token buys a chat pass for the rest
 * of the conversation. Without `TURNSTILE_SECRET_KEY` the check is skipped,
 * which is only acceptable locally.
 */
export const guardRequest = async function guardRequest({
  request,
  tenant,
  scope,
  subject,
  token,
  pass,
}: {
  request: Request;
  tenant: Tenant;
  /** What is being limited: "chat", "save" or "share". */
  scope: "chat" | "save" | "share";
  /** What a chat pass is bound to (the tour slug). */
  subject: string;
  token: string | null;
  pass: string | null;
}): Promise<GuardResult> {
  const visitor = visitorKey(request);
  const daily = scope === "chat" ? tenant.chat.dailyPerVisitor : 10;

  try {
    const [burst, day] = await Promise.all([
      incrementWindow(`precap:${tenant.id}:${scope}:burst:${visitor}`, BURST_SECONDS),
      incrementWindow(`precap:${tenant.id}:${scope}:day:${visitor}`, DAY_SECONDS),
    ]);
    if (burst > BURST_LIMIT || day > daily) {
      return { ok: false, status: 429, error: "Too many requests for now. Please try again later." };
    }
  } catch (error) {
    // A KV outage should not take the chat down with it.
    console.error("[precap] Rate limit unavailable", error);
  }

  const secret = turnstileSecret();
  if (!secret) {
    if (process.env.VERCEL_ENV === "production") {
      console.warn("[precap] TURNSTILE_SECRET_KEY is not set; requests are not challenge-protected.");
    }
    return { ok: true, pass: null };
  }

  const bound = `${tenant.id}:${subject}`;
  if (pass && isValidChatPass(pass, bound, secret)) {
    return { ok: true, pass: null };
  }

  if (token && (await verifyTurnstileToken(token, secret, clientIp(request)))) {
    return { ok: true, pass: issueChatPass(bound, secret) };
  }

  return { ok: false, status: 403, error: "Please complete the check below, then try again." };
};

/**
 * Counts one model answer against the tenant's monthly budget. False once the
 * budget is spent: the chat then answers from rules, at no model cost.
 */
export const spendChatBudget = async function spendChatBudget(tenant: Tenant): Promise<boolean> {
  try {
    // Database sites count in Postgres, so the budget holds across instances.
    if (tenant.organizationId) {
      if ((await monthTotal(tenant.id, "model_answer")) >= tenant.chat.monthlyBudget) {
        return false;
      }
      await meter(tenant, "model_answer");
      return true;
    }

    const used = await incrementWindow(`precap:${tenant.id}:chat:month:${monthKey()}`, MONTH_SECONDS);
    return used <= tenant.chat.monthlyBudget;
  } catch (error) {
    console.error("[precap] Chat budget unavailable", error);
    return true;
  }
};
