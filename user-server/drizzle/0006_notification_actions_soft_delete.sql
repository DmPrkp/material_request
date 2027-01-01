ALTER TABLE "notifications" ADD COLUMN "action_type" varchar(64);--> statement-breakpoint
ALTER TABLE "notifications" ADD COLUMN "action_id" integer;--> statement-breakpoint
ALTER TABLE "notifications" ADD COLUMN "deleted_at" timestamp with time zone;