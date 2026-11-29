import { sql } from "drizzle-orm";
import type { Data } from "@puckeditor/core";
import {
  type AnyPgColumn,
  check,
  foreignKey,
  index,
  integer,
  jsonb,
  pgEnum,
  pgTable,
  primaryKey,
  text,
  timestamp,
  unique,
} from "drizzle-orm/pg-core";
import type { AdapterAccountType } from "next-auth/adapters";

// What a user may do. New users are editors; the first admin comes from ADMIN_EMAIL.
export const userRole = pgEnum("user_role", ["admin", "editor"]);

// Auth.js Drizzle adapter tables (https://authjs.dev/getting-started/adapters/drizzle) with plural names.
// No password column: sign-in is by email magic link only.
export const users = pgTable(
  "users",
  {
    id: text("id")
      .primaryKey()
      .$defaultFn(() => crypto.randomUUID()),
    name: text("name"),
    email: text("email").unique(),
    emailVerified: timestamp("emailVerified", { mode: "date" }),
    image: text("image"),
    role: userRole("role").notNull().default("editor"),
  },
  // Auth.js looks users up by the lower-cased email, so a mixed-case row would get a duplicate user.
  (user) => [check("users_email_lower_case", sql`${user.email} = lower(${user.email})`)],
);

export const accounts = pgTable(
  "accounts",
  {
    userId: text("userId")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    type: text("type").$type<AdapterAccountType>().notNull(),
    provider: text("provider").notNull(),
    providerAccountId: text("providerAccountId").notNull(),
    refresh_token: text("refresh_token"),
    access_token: text("access_token"),
    expires_at: integer("expires_at"),
    token_type: text("token_type"),
    scope: text("scope"),
    id_token: text("id_token"),
    session_state: text("session_state"),
  },
  (account) => [primaryKey({ columns: [account.provider, account.providerAccountId] })],
);

export const sessions = pgTable("sessions", {
  sessionToken: text("sessionToken").primaryKey(),
  userId: text("userId")
    .notNull()
    .references(() => users.id, { onDelete: "cascade" }),
  expires: timestamp("expires", { mode: "date" }).notNull(),
});

export const verificationTokens = pgTable(
  "verification_tokens",
  {
    identifier: text("identifier").notNull(),
    token: text("token").notNull(),
    expires: timestamp("expires", { mode: "date" }).notNull(),
  },
  (verificationToken) => [primaryKey({ columns: [verificationToken.identifier, verificationToken.token] })],
);

// The site languages. `name` is the label in its own language ("Español"). Every `locale` column points here:
// a code change cascades, and a language that still has content cannot be deleted. LOCALE_FORMAT (src/locales.ts) copies the check.
export const locales = pgTable(
  "locales",
  {
    code: text("code").primaryKey(),
    name: text("name").notNull(),
    position: integer("position").notNull(),
  },
  (locale) => [check("locales_code_format", sql`${locale.code} ~ '^[a-z]{2,3}(-[a-z0-9]{2,8})?$'`)],
);

const localeFk = { onUpdate: "cascade", onDelete: "restrict" } as const;

// A page is served at /<slug>, a news post at /news/<slug> (publicPath in src/puck/slug.ts).
export const pageKind = pgEnum("page_kind", ["page", "post"]);

// A CMS page. The editor saves only to `draft`, so a save never changes the live page.
export const pages = pgTable(
  "pages",
  {
    id: text("id")
      .primaryKey()
      .$defaultFn(() => crypto.randomUUID()),
    // The kind is set at create and never changed; the slug can change (changeSlug). Slugs are unique per language across both kinds (one
    // namespace per language). Old slugs held by slug_redirects share that namespace: changeSlug and createPage check both tables under lockSlugs.
    kind: pageKind("kind").notNull().default("page"),
    // Set at create and never changed, like kind. Each language version of a page is its own row.
    locale: text("locale")
      .notNull()
      .references(() => locales.code, localeFk),
    // The versions of one page share this id: the id of the first version. No FK, so the first version can go and the rest stay.
    translationGroupId: text("translationGroupId").notNull(),
    slug: text("slug").notNull(),
    title: text("title").notNull(),
    draft: jsonb("draft").$type<Data>().notNull(),
    // The live version: publish and restore set it, unpublish clears it; null means the page is not live.
    publishedRevisionId: text("publishedRevisionId"),
    // The first publish sets it (goLive); republish, restore and unpublish keep it. Editors may move a post's date
    // to today or earlier (setPostDate). Metadata, not versioned in page_revisions.
    publishedAt: timestamp("publishedAt", { mode: "date", withTimezone: true }),
    createdAt: timestamp("createdAt", { mode: "date", withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updatedAt", { mode: "date", withTimezone: true }).notNull().defaultNow(),
    updatedBy: text("updatedBy").references(() => users.id, { onDelete: "set null" }),
  },
  (page) => [
    check("pages_slug_format", sql`${page.slug} ~ '^[a-z0-9]+(-[a-z0-9]+)*$'`),
    unique("pages_locale_slug_unique").on(page.locale, page.slug),
    unique("pages_translation_group_id_locale_unique").on(page.translationGroupId, page.locale),
    // The news index and feed: one language's posts, newest first (src/news.ts).
    index("pages_locale_kind_published_at_idx").on(page.locale, page.kind, page.publishedAt.desc()),
    // A page can only point at its own revision. A null publishedRevisionId skips the check (MATCH SIMPLE).
    // No "set null": on a composite FK it would null pages.id too. Revisions go only with the page-delete cascade.
    foreignKey({
      name: "pages_published_revision_same_page_fk",
      columns: [page.id, page.publishedRevisionId],
      foreignColumns: [pageRevisions.pageId, pageRevisions.id],
    }),
  ],
);

// Published snapshots of a page's Puck data. Append-only: publish and restore each add one (src/puck/publish.ts).
export const pageRevisions = pgTable(
  "page_revisions",
  {
    id: text("id")
      .primaryKey()
      .$defaultFn(() => crypto.randomUUID()),
    pageId: text("pageId")
      .notNull()
      .references((): AnyPgColumn => pages.id, { onDelete: "cascade" }),
    data: jsonb("data").$type<Data>().notNull(),
    createdAt: timestamp("createdAt", { mode: "date", withTimezone: true }).notNull().defaultNow(),
    createdBy: text("createdBy").references(() => users.id, { onDelete: "set null" }),
  },
  // The target of the same-page FK on pages. pageId comes first, so it also serves the history list and the cascade.
  (revision) => [unique("page_revisions_page_id_id_unique").on(revision.pageId, revision.id)],
);

// An old slug of a page. It points at the page id, never at a slug, so a redirect always lands on the current
// address and chains cannot occur. The row stays, so no other page of that language can take the old slug.
export const slugRedirects = pgTable(
  "slug_redirects",
  {
    // The page's language: a redirect never crosses languages.
    locale: text("locale")
      .notNull()
      .references(() => locales.code, localeFk),
    slug: text("slug").notNull(),
    pageId: text("pageId")
      .notNull()
      .references(() => pages.id, { onDelete: "cascade" }),
    createdAt: timestamp("createdAt", { mode: "date", withTimezone: true }).notNull().defaultNow(),
  },
  (redirect) => [
    primaryKey({ columns: [redirect.locale, redirect.slug] }),
    check("slug_redirects_slug_format", sql`${redirect.slug} ~ '^[a-z0-9]+(-[a-z0-9]+)*$'`),
    index("slug_redirects_page_id_idx").on(redirect.pageId),
  ],
);

// Uploaded files. The object is in the S3 bucket at `key`; uploadedAt stays null while the upload is pending.
export const media = pgTable("media", {
  id: text("id")
    .primaryKey()
    .$defaultFn(() => crypto.randomUUID()),
  key: text("key").notNull().unique(),
  filename: text("filename").notNull(),
  contentType: text("contentType").notNull(),
  size: integer("size").notNull(),
  uploadedBy: text("uploadedBy").references(() => users.id, { onDelete: "set null" }),
  createdAt: timestamp("createdAt", { mode: "date", withTimezone: true }).notNull().defaultNow(),
  uploadedAt: timestamp("uploadedAt", { mode: "date", withTimezone: true }),
  // null = not set yet (flagged in the library); '' = decorative; #14 renders `alt ?? ''`.
  alt: text("alt"),
});

// Site-wide settings: one row (id = 1). Each column null = the default in src/brand.ts.
// Later settings (#16 SEO, #20 analytics) add their own columns here.
export const siteSettings = pgTable(
  "site_settings",
  {
    id: integer("id").primaryKey().default(1),
    siteName: text("siteName"),
    // The media delete action refuses the logo file; the FK is only the safety net.
    logoMediaId: text("logoMediaId").references(() => media.id, { onDelete: "set null" }),
    primaryLight: text("primaryLight"),
    primaryDark: text("primaryDark"),
    font: text("font"),
    // #16 search and sharing defaults. The media delete action refuses the file; the FK is only the safety net.
    defaultDescription: text("defaultDescription"),
    defaultShareImageId: text("defaultShareImageId").references(() => media.id, { onDelete: "set null" }),
    // #20 analytics: a provider from the allowlist and its ID. Both set or both null (the check below).
    analyticsProvider: text("analyticsProvider"),
    analyticsId: text("analyticsId"),
    // Keeps its default (the locale columns drop theirs): saveSiteSettings upserts only the columns it gets.
    defaultLocale: text("defaultLocale")
      .notNull()
      .default("en")
      .references(() => locales.code, localeFk),
    updatedAt: timestamp("updatedAt", { mode: "date", withTimezone: true }).notNull().defaultNow(),
    updatedBy: text("updatedBy").references(() => users.id, { onDelete: "set null" }),
  },
  // The colors reach CSS: only a 6-digit lower-case hex gets in (the action and the layout check again).
  (s) => [
    check("site_settings_single_row", sql`${s.id} = 1`),
    check("site_settings_primary_light_hex", sql`${s.primaryLight} ~ '^#[0-9a-f]{6}$'`),
    check("site_settings_primary_dark_hex", sql`${s.primaryDark} ~ '^#[0-9a-f]{6}$'`),
    check("site_settings_default_description_length", sql`char_length(${s.defaultDescription}) <= 300`),
    check("site_settings_font", sql`${s.font} in ('geist', 'system', 'serif')`),
    // The ID goes into a script tag: the patterns copy src/analytics.ts (the action and the layout check again).
    check(
      "site_settings_analytics",
      // coalesce matters: a null provider or id makes a branch null, and a null check result passes.
      sql`coalesce(
        (${s.analyticsProvider} is null and ${s.analyticsId} is null)
        or (${s.analyticsProvider} = 'plausible' and ${s.analyticsId} ~ '^[a-z0-9-]+(\\.[a-z0-9-]+)+$' and char_length(${s.analyticsId}) <= 253)
        or (${s.analyticsProvider} = 'google' and ${s.analyticsId} ~ '^G-[A-Z0-9]{4,20}$'),
        false)`,
    ),
  ],
);

// The public site menu: top items (parentId null) and their children. parseMenu (src/menu.ts) allows two levels only.
// Each item links to a page (by id, so a slug change or a page delete follows) or to a URL, never both.
export const menuItems = pgTable(
  "menu_items",
  {
    id: text("id")
      .primaryKey()
      .$defaultFn(() => crypto.randomUUID()),
    // One menu per language.
    locale: text("locale")
      .notNull()
      .references(() => locales.code, localeFk),
    parentId: text("parentId").references((): AnyPgColumn => menuItems.id, { onDelete: "cascade" }),
    position: integer("position").notNull(),
    label: text("label").notNull(),
    // The cascade also removes the children of a deleted top item. A future page-delete action must call
    // updateTag(MENU_TAG) (src/menu.ts), or the cached public menu keeps the gone links.
    pageId: text("pageId").references(() => pages.id, { onDelete: "cascade" }),
    url: text("url"),
  },
  (item) => [
    check("menu_items_one_link", sql`num_nonnulls(${item.pageId}, ${item.url}) = 1`),
    index("menu_items_locale_position_idx").on(item.locale, item.position),
  ],
);
