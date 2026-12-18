CREATE TABLE "site_catalogues" (
	"site_id" text PRIMARY KEY NOT NULL,
	"entries" jsonb NOT NULL,
	"fetched_at" timestamp with time zone NOT NULL,
	"last_error" text
);
--> statement-breakpoint
ALTER TABLE "site_catalogues" ADD CONSTRAINT "site_catalogues_site_id_sites_id_fk" FOREIGN KEY ("site_id") REFERENCES "public"."sites"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "site_catalogues" ENABLE ROW LEVEL SECURITY;
