// Counters in Upstash Redis over its REST API (Vercel's Redis integration
// sets `KV_REST_API_URL` and `KV_REST_API_TOKEN`). Without them, counts live
// in this instance's memory: fine for local runs, not for production.

// Main variables.
//
const memory = new Map<string, { count: number; expires: number }>();
// Functions.
//
const config = function config(): { url: string; token: string } | null {
  const url = process.env.KV_REST_API_URL?.trim().replace(/\/+$/, "");
  const token = process.env.KV_REST_API_TOKEN?.trim();
  return url && token ? { url, token } : null;
};

/** Counts one hit in a fixed window that starts with the first hit; returns the count so far. */
export const incrementWindow = async function incrementWindow(key: string, windowSeconds: number): Promise<number> {
  const ttl = Math.max(1, Math.floor(windowSeconds));
  const kv = config();

  if (!kv) {
    const now = Date.now();
    const entry = memory.get(key);
    const next = entry && entry.expires > now ? { ...entry, count: entry.count + 1 } : { count: 1, expires: now + ttl * 1000 };
    memory.set(key, next);
    return next.count;
  }

  // `SET … NX` starts the window with its expiry; `INCR` keeps that expiry.
  const res = await fetch(`${kv.url}/pipeline`, {
    method: "POST",
    headers: { Authorization: `Bearer ${kv.token}`, "Content-Type": "application/json" },
    body: JSON.stringify([
      ["SET", key, 0, "EX", ttl, "NX"],
      ["INCR", key],
    ]),
    cache: "no-store",
  });
  if (!res.ok) {
    throw new Error(`KV responded with HTTP ${res.status}`);
  }

  const out = (await res.json()) as Array<{ result?: unknown; error?: string }>;
  const count = Number(out[1]?.result);
  if (!Number.isFinite(count)) {
    throw new Error(out[1]?.error ?? "KV returned no count");
  }
  return count;
};

/** `YYYY-MM` in UTC, for monthly budgets and metering. */
export const monthKey = function monthKey(now = new Date()): string {
  return now.toISOString().slice(0, 7);
};
