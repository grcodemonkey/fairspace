CREATE TABLE "locales" (
	"code" text PRIMARY KEY NOT NULL,
	"name" text NOT NULL,
	"position" integer NOT NULL,
	CONSTRAINT "locales_code_format" CHECK ("locales"."code" ~ '^[a-z]{2,3}(-[a-z0-9]{2,8})?$')
);
--> statement-breakpoint
-- Hand-written (#76): every existing site starts with English as its one language; Settings can change the code (FK cascade).
INSERT INTO "locales" ("code", "name", "position") VALUES ('en', 'English', 0);--> statement-breakpoint
-- DEFAULT 'en' added by hand: drizzle-kit emits NOT NULL with no default, which fails on tables that have rows. Dropped at the end.
ALTER TABLE "menu_items" ADD COLUMN "locale" text DEFAULT 'en' NOT NULL;--> statement-breakpoint
ALTER TABLE "pages" ADD COLUMN "locale" text DEFAULT 'en' NOT NULL;--> statement-breakpoint
ALTER TABLE "slug_redirects" ADD COLUMN "locale" text DEFAULT 'en' NOT NULL;--> statement-breakpoint
-- Nullable first, by hand: a column default cannot refer to another column, so the backfill sets the group id to the page's own id.
ALTER TABLE "pages" ADD COLUMN "translationGroupId" text;--> statement-breakpoint
UPDATE "pages" SET "translationGroupId" = "id";--> statement-breakpoint
ALTER TABLE "pages" ALTER COLUMN "translationGroupId" SET NOT NULL;--> statement-breakpoint
ALTER TABLE "site_settings" ADD COLUMN "defaultLocale" text DEFAULT 'en' NOT NULL;--> statement-breakpoint
-- Hand-written: the settings row always exists from here on, so the default language is always stored.
INSERT INTO "site_settings" ("id") VALUES (1) ON CONFLICT DO NOTHING;--> statement-breakpoint
ALTER TABLE "menu_items" ADD CONSTRAINT "menu_items_locale_locales_code_fk" FOREIGN KEY ("locale") REFERENCES "public"."locales"("code") ON DELETE restrict ON UPDATE cascade;--> statement-breakpoint
ALTER TABLE "pages" ADD CONSTRAINT "pages_locale_locales_code_fk" FOREIGN KEY ("locale") REFERENCES "public"."locales"("code") ON DELETE restrict ON UPDATE cascade;--> statement-breakpoint
ALTER TABLE "site_settings" ADD CONSTRAINT "site_settings_defaultLocale_locales_code_fk" FOREIGN KEY ("defaultLocale") REFERENCES "public"."locales"("code") ON DELETE restrict ON UPDATE cascade;--> statement-breakpoint
ALTER TABLE "slug_redirects" ADD CONSTRAINT "slug_redirects_locale_locales_code_fk" FOREIGN KEY ("locale") REFERENCES "public"."locales"("code") ON DELETE restrict ON UPDATE cascade;--> statement-breakpoint
-- Moved by hand below the backfill and the FKs: the keys need the new columns filled. Each old key goes just before its replacement.
ALTER TABLE "pages" DROP CONSTRAINT "pages_slug_unique";--> statement-breakpoint
ALTER TABLE "pages" ADD CONSTRAINT "pages_locale_slug_unique" UNIQUE("locale","slug");--> statement-breakpoint
ALTER TABLE "pages" ADD CONSTRAINT "pages_translation_group_id_locale_unique" UNIQUE("translationGroupId","locale");--> statement-breakpoint
DROP INDEX "pages_kind_published_at_idx";--> statement-breakpoint
CREATE INDEX "pages_locale_kind_published_at_idx" ON "pages" USING btree ("locale","kind","publishedAt" DESC NULLS LAST);--> statement-breakpoint
-- drizzle-kit left this commented out with a "<constraint_name>" placeholder; the name is Postgres's default for the 0013 PK.
ALTER TABLE "slug_redirects" DROP CONSTRAINT "slug_redirects_pkey";--> statement-breakpoint
ALTER TABLE "slug_redirects" ADD CONSTRAINT "slug_redirects_locale_slug_pk" PRIMARY KEY("locale","slug");--> statement-breakpoint
CREATE INDEX "menu_items_locale_position_idx" ON "menu_items" USING btree ("locale","position");--> statement-breakpoint
-- Hand-written: the app always sets the language, and the schema declares no default (spec #75).
ALTER TABLE "menu_items" ALTER COLUMN "locale" DROP DEFAULT;--> statement-breakpoint
ALTER TABLE "pages" ALTER COLUMN "locale" DROP DEFAULT;--> statement-breakpoint
ALTER TABLE "slug_redirects" ALTER COLUMN "locale" DROP DEFAULT;
