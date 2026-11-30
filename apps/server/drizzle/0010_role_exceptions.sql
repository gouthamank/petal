ALTER TABLE "channel_overrides" ADD COLUMN "role_id" uuid;--> statement-breakpoint
DELETE FROM "channel_overrides" WHERE "target_type" <> 'role';--> statement-breakpoint
UPDATE "channel_overrides" SET "role_id" = "target_id"::uuid;--> statement-breakpoint
DELETE FROM "channel_overrides" WHERE "role_id" NOT IN (SELECT "id" FROM "roles");--> statement-breakpoint
ALTER TABLE "channel_overrides" ALTER COLUMN "role_id" SET NOT NULL;--> statement-breakpoint
ALTER TABLE "channel_overrides" DROP CONSTRAINT "channel_overrides_channel_id_target_type_target_id_pk";--> statement-breakpoint
ALTER TABLE "channel_overrides" DROP COLUMN "target_type";--> statement-breakpoint
ALTER TABLE "channel_overrides" DROP COLUMN "target_id";--> statement-breakpoint
ALTER TABLE "channel_overrides" ADD CONSTRAINT "channel_overrides_channel_id_role_id_pk" PRIMARY KEY("channel_id","role_id");--> statement-breakpoint
ALTER TABLE "channel_overrides" ADD CONSTRAINT "channel_overrides_role_id_roles_id_fk" FOREIGN KEY ("role_id") REFERENCES "public"."roles"("id") ON DELETE cascade ON UPDATE no action;
