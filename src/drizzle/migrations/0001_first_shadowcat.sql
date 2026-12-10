CREATE TYPE "public"."priorityEnum" AS ENUM('low', 'medium', 'high');--> statement-breakpoint
CREATE TYPE "public"."taskStatusEnum" AS ENUM('todo', 'in_progress', 'completed');--> statement-breakpoint
CREATE TABLE "projectsTable" (
	"projectId" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"name" text NOT NULL,
	"description" text,
	"ownerId" uuid NOT NULL,
	"status" "statusEnum" DEFAULT 'active' NOT NULL,
	"createdAt" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "taskCommentsTable" (
	"commentId" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"body" text NOT NULL,
	"taskId" uuid NOT NULL,
	"authorId" uuid NOT NULL,
	"createdAt" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "tasksTable" (
	"taskId" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"title" text NOT NULL,
	"description" text,
	"status" "taskStatusEnum" DEFAULT 'todo' NOT NULL,
	"priority" "priorityEnum" DEFAULT 'medium' NOT NULL,
	"dueDate" timestamp,
	"projectId" uuid NOT NULL,
	"createdBy" uuid NOT NULL,
	"assignedTo" uuid,
	"createdAt" timestamp DEFAULT now() NOT NULL,
	"updatedAt" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "usersTable" (
	"userId" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"fullName" text NOT NULL,
	"email" text NOT NULL,
	"phone" text,
	"passwordHash" text NOT NULL,
	"status" "statusEnum" DEFAULT 'active' NOT NULL,
	"createdAt" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "usersTable_email_unique" UNIQUE("email")
);
--> statement-breakpoint
ALTER TABLE "projectsTable" ADD CONSTRAINT "projectsTable_ownerId_usersTable_userId_fk" FOREIGN KEY ("ownerId") REFERENCES "public"."usersTable"("userId") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "taskCommentsTable" ADD CONSTRAINT "taskCommentsTable_taskId_tasksTable_taskId_fk" FOREIGN KEY ("taskId") REFERENCES "public"."tasksTable"("taskId") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "taskCommentsTable" ADD CONSTRAINT "taskCommentsTable_authorId_usersTable_userId_fk" FOREIGN KEY ("authorId") REFERENCES "public"."usersTable"("userId") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "tasksTable" ADD CONSTRAINT "tasksTable_projectId_projectsTable_projectId_fk" FOREIGN KEY ("projectId") REFERENCES "public"."projectsTable"("projectId") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "tasksTable" ADD CONSTRAINT "tasksTable_createdBy_usersTable_userId_fk" FOREIGN KEY ("createdBy") REFERENCES "public"."usersTable"("userId") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "tasksTable" ADD CONSTRAINT "tasksTable_assignedTo_usersTable_userId_fk" FOREIGN KEY ("assignedTo") REFERENCES "public"."usersTable"("userId") ON DELETE set null ON UPDATE no action;