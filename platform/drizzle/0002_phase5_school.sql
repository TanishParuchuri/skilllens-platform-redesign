CREATE TYPE "public"."class_kind" AS ENUM('class', 'batch');--> statement-breakpoint
CREATE TYPE "public"."invitation_status" AS ENUM('pending', 'accepted', 'revoked', 'expired');--> statement-breakpoint
CREATE TYPE "public"."collection_visibility" AS ENUM('private', 'institution');--> statement-breakpoint
CREATE TABLE "institution_invitations" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"institution_id" uuid NOT NULL,
	"email" text NOT NULL,
	"full_name" text,
	"role" "institution_role" NOT NULL,
	"department_id" uuid,
	"class_ids" uuid[] DEFAULT '{}'::uuid[] NOT NULL,
	"academic_year_id" uuid,
	"external_id" text,
	"permissions" text[],
	"token_hash" text NOT NULL,
	"status" "invitation_status" DEFAULT 'pending' NOT NULL,
	"invited_by" uuid,
	"expires_at" timestamp with time zone NOT NULL,
	"accepted_at" timestamp with time zone,
	"accepted_user_id" uuid,
	"last_sent_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "class_groups" ADD COLUMN "kind" "class_kind" DEFAULT 'class' NOT NULL;--> statement-breakpoint
ALTER TABLE "class_groups" ADD COLUMN "code" text;--> statement-breakpoint
ALTER TABLE "class_groups" ADD COLUMN "description" text;--> statement-breakpoint
ALTER TABLE "class_groups" ADD COLUMN "subject_id" uuid;--> statement-breakpoint
ALTER TABLE "class_groups" ADD COLUMN "created_by" uuid;--> statement-breakpoint
ALTER TABLE "institution_memberships" ADD COLUMN "permissions" text[];--> statement-breakpoint
ALTER TABLE "institution_memberships" ADD COLUMN "academic_year_id" uuid;--> statement-breakpoint
ALTER TABLE "institution_memberships" ADD COLUMN "external_id" text;--> statement-breakpoint
ALTER TABLE "institution_memberships" ADD COLUMN "deactivated_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "question_collections" ADD COLUMN "visibility" "collection_visibility" DEFAULT 'private' NOT NULL;--> statement-breakpoint
ALTER TABLE "question_collections" ADD COLUMN "subject_id" uuid;--> statement-breakpoint
ALTER TABLE "assessment_attempts" ADD COLUMN "attempt_no" integer DEFAULT 1 NOT NULL;--> statement-breakpoint
ALTER TABLE "assessment_attempts" ADD COLUMN "feedback" text;--> statement-breakpoint
ALTER TABLE "assessment_attempts" ADD COLUMN "graded_by" uuid;--> statement-breakpoint
ALTER TABLE "assessment_attempts" ADD COLUMN "graded_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "assessments" ADD COLUMN "academic_level_id" uuid;--> statement-breakpoint
ALTER TABLE "assessments" ADD COLUMN "course_level_id" uuid;--> statement-breakpoint
ALTER TABLE "assessments" ADD COLUMN "topic_ids" uuid[] DEFAULT '{}'::uuid[] NOT NULL;--> statement-breakpoint
ALTER TABLE "assessments" ADD COLUMN "results_released_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "attempt_questions" ADD COLUMN "flagged" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "institution_invitations" ADD CONSTRAINT "institution_invitations_institution_id_institutions_id_fk" FOREIGN KEY ("institution_id") REFERENCES "public"."institutions"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "institution_invitations" ADD CONSTRAINT "institution_invitations_department_id_departments_id_fk" FOREIGN KEY ("department_id") REFERENCES "public"."departments"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "institution_invitations" ADD CONSTRAINT "institution_invitations_invited_by_users_id_fk" FOREIGN KEY ("invited_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "institution_invitations" ADD CONSTRAINT "institution_invitations_accepted_user_id_users_id_fk" FOREIGN KEY ("accepted_user_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "invitations_token_uq" ON "institution_invitations" USING btree ("token_hash");--> statement-breakpoint
CREATE INDEX "invitations_inst_idx" ON "institution_invitations" USING btree ("institution_id","status");--> statement-breakpoint
CREATE INDEX "invitations_email_idx" ON "institution_invitations" USING btree (lower("email"));--> statement-breakpoint
ALTER TABLE "class_groups" ADD CONSTRAINT "class_groups_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "question_collections" ADD CONSTRAINT "question_collections_subject_id_subjects_id_fk" FOREIGN KEY ("subject_id") REFERENCES "public"."subjects"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "assessment_attempts" ADD CONSTRAINT "assessment_attempts_graded_by_users_id_fk" FOREIGN KEY ("graded_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;