// Applies drizzle/ migrations to the production database before `next build`
// (Vercel). Skipped when no database is configured, e.g. local builds, which
// migrate their embedded PGlite on first use instead.
//
// Tries the direct (non-pooling) URL first, then the pooled one: Supabase's
// direct host can be IPv6-only, which some build machines can't reach.
import { drizzle } from "drizzle-orm/postgres-js";
import { migrate } from "drizzle-orm/postgres-js/migrator";
import postgres from "postgres";

const urls = [process.env.POSTGRES_URL_NON_POOLING, process.env.POSTGRES_URL].map((url) => (url || "").trim()).filter(Boolean);
if (!urls.length) {
  console.log("[precap] No POSTGRES_URL: skipping migrations.");
  process.exit(0);
}

let lastError;
for (const [index, url] of urls.entries()) {
  const client = postgres(url, { max: 1, prepare: false, connect_timeout: 15, ssl: url.includes("localhost") ? false : "require" });
  try {
    await migrate(drizzle(client), { migrationsFolder: "drizzle" });
    console.log(`[precap] Database migrations applied (${index === 0 && urls.length > 1 ? "direct" : "pooled"} connection).`);
    lastError = undefined;
    break;
  } catch (error) {
    lastError = error;
    console.warn(`[precap] Migration attempt ${index + 1} failed: ${error instanceof Error ? error.message : error}`);
  } finally {
    await client.end({ timeout: 5 });
  }
}

if (lastError) {
  throw lastError;
}
