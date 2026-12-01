ALTER TABLE "messages" ADD COLUMN "nonce" text;--> statement-breakpoint
CREATE UNIQUE INDEX "messages_author_nonce_idx" ON "messages" USING btree ("author_id","nonce");