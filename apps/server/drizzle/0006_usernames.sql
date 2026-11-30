ALTER TABLE "user" ADD COLUMN "username" text;--> statement-breakpoint
UPDATE "user" SET "username" = 'user' || substr(md5("id"), 1, 8);--> statement-breakpoint
ALTER TABLE "user" ALTER COLUMN "username" SET NOT NULL;--> statement-breakpoint
ALTER TABLE "user" ADD COLUMN "username_changed_at" timestamp with time zone;--> statement-breakpoint
CREATE UNIQUE INDEX "user_username_lower" ON "user" USING btree (lower("username"));
