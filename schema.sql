-- AlgoChat PostgreSQL schema (matches src/db/schema.ts).
-- Safe to re-run: paste into Neon, Supabase, or Netlify DB SQL Editor,
-- or run `npm run db:push` once with your database environment variable set.

CREATE TABLE IF NOT EXISTS "profiles" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "firebase_uid" text UNIQUE,
  "username" text NOT NULL UNIQUE,
  "full_name" text NOT NULL,
  "email" text NOT NULL UNIQUE,
  "password_hash" text,
  "email_verified" boolean DEFAULT false NOT NULL,
  "avatar_url" text,
  "bio" text DEFAULT '' NOT NULL,
  "last_seen" timestamp with time zone DEFAULT now() NOT NULL,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL
);

CREATE INDEX IF NOT EXISTS "profiles_username_idx" ON "profiles" ("username");
CREATE INDEX IF NOT EXISTS "profiles_email_idx" ON "profiles" ("email");
CREATE INDEX IF NOT EXISTS "profiles_full_name_idx" ON "profiles" ("full_name");

CREATE TABLE IF NOT EXISTS "user_sessions" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "profile_id" uuid NOT NULL REFERENCES "profiles" ("id") ON DELETE CASCADE,
  "token_hash" text NOT NULL UNIQUE,
  "expires_at" timestamp with time zone NOT NULL,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL
);

CREATE INDEX IF NOT EXISTS "user_sessions_profile_idx" ON "user_sessions" ("profile_id");
CREATE INDEX IF NOT EXISTS "user_sessions_expires_idx" ON "user_sessions" ("expires_at");

CREATE TABLE IF NOT EXISTS "conversations" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "direct_key" text UNIQUE,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL
);

CREATE INDEX IF NOT EXISTS "conversations_updated_at_idx" ON "conversations" ("updated_at");

CREATE TABLE IF NOT EXISTS "conversation_members" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "conversation_id" uuid NOT NULL REFERENCES "conversations" ("id") ON DELETE CASCADE,
  "user_id" uuid NOT NULL REFERENCES "profiles" ("id") ON DELETE CASCADE,
  "joined_at" timestamp with time zone DEFAULT now() NOT NULL
);

CREATE UNIQUE INDEX IF NOT EXISTS "conversation_members_unique_idx"
  ON "conversation_members" ("conversation_id", "user_id");
CREATE INDEX IF NOT EXISTS "conversation_members_user_idx"
  ON "conversation_members" ("user_id");

CREATE TABLE IF NOT EXISTS "attachments" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "uploader_id" uuid NOT NULL REFERENCES "profiles" ("id") ON DELETE CASCADE,
  "conversation_id" uuid REFERENCES "conversations" ("id") ON DELETE CASCADE,
  "file_name" text NOT NULL,
  "mime_type" text NOT NULL,
  "size_bytes" integer NOT NULL,
  "data_base64" text NOT NULL,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL
);

CREATE INDEX IF NOT EXISTS "attachments_conversation_idx" ON "attachments" ("conversation_id");
CREATE INDEX IF NOT EXISTS "attachments_uploader_idx" ON "attachments" ("uploader_id");

CREATE TABLE IF NOT EXISTS "messages" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "conversation_id" uuid NOT NULL REFERENCES "conversations" ("id") ON DELETE CASCADE,
  "sender_id" uuid NOT NULL REFERENCES "profiles" ("id") ON DELETE CASCADE,
  "content" text DEFAULT '' NOT NULL,
  "message_type" text DEFAULT 'text' NOT NULL,
  "attachment_url" text,
  "attachment_name" text,
  "attachment_mime" text,
  "attachment_size" integer,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "read_at" timestamp with time zone,
  "reply_to_message_id" uuid REFERENCES "messages" ("id") ON DELETE SET NULL
);

CREATE INDEX IF NOT EXISTS "messages_conversation_created_idx"
  ON "messages" ("conversation_id", "created_at");
CREATE INDEX IF NOT EXISTS "messages_sender_idx" ON "messages" ("sender_id");

CREATE TABLE IF NOT EXISTS "blocked_users" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "blocker_id" uuid NOT NULL REFERENCES "profiles" ("id") ON DELETE CASCADE,
  "blocked_id" uuid NOT NULL REFERENCES "profiles" ("id") ON DELETE CASCADE,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL
);

CREATE UNIQUE INDEX IF NOT EXISTS "blocked_users_unique_idx"
  ON "blocked_users" ("blocker_id", "blocked_id");
CREATE INDEX IF NOT EXISTS "blocked_users_blocked_idx"
  ON "blocked_users" ("blocked_id");
