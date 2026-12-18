CREATE TABLE "shared_trips" (
	"id" text PRIMARY KEY NOT NULL,
	"site_id" text NOT NULL,
	"slug" text NOT NULL,
	"tour" jsonb NOT NULL,
	"snapshot" jsonb NOT NULL,
	"name" text DEFAULT '' NOT NULL,
	"views" integer DEFAULT 0 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"expires_at" timestamp with time zone NOT NULL
);
--> statement-breakpoint
CREATE INDEX "shared_trips_expires_idx" ON "shared_trips" USING btree ("expires_at");--> statement-breakpoint
CREATE INDEX "shared_trips_site_idx" ON "shared_trips" USING btree ("site_id");--> statement-breakpoint
ALTER TABLE "shared_trips" ENABLE ROW LEVEL SECURITY;
