import { answerFromTour } from "@mrzen/precap";
import { PRECAP_CHAT_HEADERS, readPrecapChatRequest, streamPrecapAnswer } from "@mrzen/precap/server";
import { corsHeaders, jsonError } from "@/lib/cors";
import { guardRequest, spendChatBudget } from "@/lib/guard";
import { incrementWindow, monthKey } from "@/lib/kv";
import { getTenant } from "@/lib/tenants/store";
import { loadTour } from "@/lib/tours";
// Main variables.
//
export const dynamic = "force-dynamic";
export const maxDuration = 60;
// Functions.
//
/**
 * Answers a question about one tour, grounded only on that tour's data as the
 * server builds it. Claude while the tenant has budget, rules-based answers
 * otherwise. Streams plain text.
 */
export async function POST(request: Request, { params }: { params: Promise<{ tenant: string }> }) {
  const tenant = await getTenant((await params).tenant);
  const cors = corsHeaders(tenant, request);
  if (!tenant || !tenant.chat.enabled) {
    return jsonError("Chat is not available here.", 404, cors);
  }

  const chat = readPrecapChatRequest(await request.json().catch(() => null));
  if (!chat) {
    return jsonError("Ask a question about this tour.", 400, cors);
  }

  const guard = await guardRequest({ request, tenant, scope: "chat", subject: chat.slug, token: chat.token, pass: chat.pass });
  if (!guard.ok) {
    return jsonError(guard.error, guard.status, cors);
  }

  const result = await loadTour(tenant, chat.slug);
  if (!result.ok) {
    return jsonError(result.error, result.status, cors);
  }

  void incrementWindow(`precap:${tenant.id}:usage:${monthKey()}:chat_question`, 400 * 24 * 60 * 60).catch(() => null);
  const useModel = Boolean(process.env.ANTHROPIC_API_KEY) && (await spendChatBudget(tenant));
  const headers: Record<string, string> = {
    ...cors,
    "Content-Type": "text/plain; charset=utf-8",
    "Cache-Control": "no-store",
    [PRECAP_CHAT_HEADERS.mode]: useModel ? "claude" : "rules",
  };
  if (guard.pass) {
    headers[PRECAP_CHAT_HEADERS.pass] = guard.pass;
  }

  if (!useModel) {
    return new Response(answerFromTour(result.tour, chat.question, chat.month), { headers });
  }

  const stream = streamPrecapAnswer({
    tour: result.tour,
    question: chat.question,
    history: chat.history,
    month: chat.month,
    operator: tenant.name,
    model: tenant.chat.model || process.env.PRECAP_CHAT_MODEL?.trim() || undefined,
  });
  return new Response(stream, { headers });
}

export async function OPTIONS(request: Request, { params }: { params: Promise<{ tenant: string }> }) {
  const tenant = await getTenant((await params).tenant);
  return new Response(null, { status: 204, headers: corsHeaders(tenant, request) });
}
