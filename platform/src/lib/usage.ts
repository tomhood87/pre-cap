import "server-only";

import { and, eq, gte, like, sql } from "drizzle-orm";
import { getDb, hasDatabase, schema } from "@/db/client";
// Types.
//
import type { Tenant } from "./tenants/types";
// Properties.
//
export type UsageMetric = "open" | "chat_question" | "model_answer" | "save" | "share" | "share_email" | "shared_open";
// Functions.
//
const today = function today(): string {
  return new Date().toISOString().slice(0, 10);
};

/** Counts one event for a database site. Never throws: metering must not
 * break the explorer. Code-defined sites (the demo) are not metered. */
export const meter = async function meter(tenant: Tenant, metric: UsageMetric, by = 1): Promise<number | null> {
  if (!tenant.organizationId || !hasDatabase()) {
    return null;
  }

  try {
    const db = await getDb();
    const [row] = await db
      .insert(schema.usageDaily)
      .values({ siteId: tenant.id, day: today(), metric, count: by })
      .onConflictDoUpdate({
        target: [schema.usageDaily.siteId, schema.usageDaily.day, schema.usageDaily.metric],
        set: { count: sql`${schema.usageDaily.count} + ${by}` },
      })
      .returning({ count: schema.usageDaily.count });
    return row?.count ?? null;
  } catch (error) {
    console.error(`[precap] ${tenant.id}: usage not recorded`, error);
    return null;
  }
};

/** This calendar month's total for one metric. */
export const monthTotal = async function monthTotal(siteId: string, metric: UsageMetric): Promise<number> {
  const db = await getDb();
  const [row] = await db
    .select({ total: sql<number>`coalesce(sum(${schema.usageDaily.count}), 0)::int` })
    .from(schema.usageDaily)
    .where(
      and(
        eq(schema.usageDaily.siteId, siteId),
        eq(schema.usageDaily.metric, metric),
        like(schema.usageDaily.day, `${today().slice(0, 7)}-%`),
      ),
    );
  return Number(row?.total ?? 0);
};

/** Daily counts for the last `days` days, for the admin app. */
export const recentUsage = async function recentUsage(siteId: string, days = 30) {
  const since = new Date(Date.now() - days * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);
  const db = await getDb();
  return db
    .select({ day: schema.usageDaily.day, metric: schema.usageDaily.metric, count: schema.usageDaily.count })
    .from(schema.usageDaily)
    .where(and(eq(schema.usageDaily.siteId, siteId), gte(schema.usageDaily.day, since)));
};
