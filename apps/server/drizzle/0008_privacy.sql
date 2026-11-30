ALTER TABLE "user" ADD COLUMN "dm_policy" text DEFAULT 'servers' NOT NULL;--> statement-breakpoint
ALTER TABLE "user" ADD COLUMN "friend_request_policy" text DEFAULT 'everyone' NOT NULL;--> statement-breakpoint
ALTER TABLE "user" ADD COLUMN "activity_policy" text DEFAULT 'friends' NOT NULL;