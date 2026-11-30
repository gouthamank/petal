CREATE TABLE "channel_overrides" (
	"channel_id" uuid NOT NULL,
	"target_type" text NOT NULL,
	"target_id" text NOT NULL,
	"allow" integer DEFAULT 0 NOT NULL,
	"deny" integer DEFAULT 0 NOT NULL,
	CONSTRAINT "channel_overrides_channel_id_target_type_target_id_pk" PRIMARY KEY("channel_id","target_type","target_id")
);
--> statement-breakpoint
CREATE TABLE "member_roles" (
	"server_id" uuid NOT NULL,
	"user_id" text NOT NULL,
	"role_id" uuid NOT NULL,
	CONSTRAINT "member_roles_server_id_user_id_role_id_pk" PRIMARY KEY("server_id","user_id","role_id")
);
--> statement-breakpoint
CREATE TABLE "roles" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"server_id" uuid NOT NULL,
	"name" text NOT NULL,
	"color" text,
	"position" integer NOT NULL,
	"permissions" integer NOT NULL,
	"everyone" boolean DEFAULT false NOT NULL,
	"hoist" boolean DEFAULT false NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "channel_overrides" ADD CONSTRAINT "channel_overrides_channel_id_channels_id_fk" FOREIGN KEY ("channel_id") REFERENCES "public"."channels"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "member_roles" ADD CONSTRAINT "member_roles_role_id_roles_id_fk" FOREIGN KEY ("role_id") REFERENCES "public"."roles"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "member_roles" ADD CONSTRAINT "member_roles_server_id_user_id_server_members_server_id_user_id_fk" FOREIGN KEY ("server_id","user_id") REFERENCES "public"."server_members"("server_id","user_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "roles" ADD CONSTRAINT "roles_server_id_servers_id_fk" FOREIGN KEY ("server_id") REFERENCES "public"."servers"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "roles_server_idx" ON "roles" USING btree ("server_id");--> statement-breakpoint
INSERT INTO "roles" ("server_id", "name", "position", "permissions", "everyone") SELECT "id", '@everyone', 0, 2287, true FROM "servers";--> statement-breakpoint
INSERT INTO "roles" ("server_id", "name", "position", "permissions", "hoist") SELECT "id", 'Admin', 1, 131072, true FROM "servers";--> statement-breakpoint
INSERT INTO "member_roles" ("server_id", "user_id", "role_id") SELECT m."server_id", m."user_id", r."id" FROM "server_members" m JOIN "roles" r ON r."server_id" = m."server_id" AND r."name" = 'Admin' AND NOT r."everyone" WHERE m."role" = 'admin';--> statement-breakpoint
ALTER TABLE "server_members" DROP COLUMN "role";--> statement-breakpoint
DROP TYPE "public"."member_role";