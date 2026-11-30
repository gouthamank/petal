UPDATE "roles" SET "permissions" = ("permissions" & 65535) | (("permissions" >> 17) << 16);--> statement-breakpoint
UPDATE "channel_overrides" SET "allow" = ("allow" & 65535) | (("allow" >> 17) << 16), "deny" = ("deny" & 65535) | (("deny" >> 17) << 16);--> statement-breakpoint
ALTER TABLE "server_members" DROP COLUMN "nickname";
