-- Supabase exposes the public schema over its REST API to anyone with the
-- (public) anon key. Row level security with no policies denies all of it;
-- the platform connects as the table owner, which RLS does not restrict.
ALTER TABLE "organizations" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "sites" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "tour_snapshots" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "usage_daily" ENABLE ROW LEVEL SECURITY;
