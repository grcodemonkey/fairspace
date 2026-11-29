// @vitest-environment node
// 0014 runs in the Vercel build on live data: this checks its backfill on rows made before it.
import { cpSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { drizzle } from "drizzle-orm/postgres-js";
import { migrate } from "drizzle-orm/postgres-js/migrator";
import postgres from "postgres";
import { afterAll, beforeAll, expect, test } from "vitest";

const url = new URL(process.env.DATABASE_URL!);
const admin = postgres(url.href, { max: 1, onnotice: () => {} });
const created: { name: string; client: postgres.Sql }[] = [];
let client: postgres.Sql;
let before: string;

const run = (folder: string, sql = client) => migrate(drizzle({ client: sql }), { migrationsFolder: folder });

/** A new temp database migrated to 0013: the state of a site before this migration. afterAll drops it. */
async function databaseAt0013() {
  const name = `fairspace_mig_${Math.random().toString(36).slice(2, 10)}_test`;
  await admin.unsafe(`create database "${name}"`);
  const sql = postgres(Object.assign(new URL(url), { pathname: `/${name}` }).href, { max: 1, onnotice: () => {} });
  created.push({ name, client: sql });
  await run(before, sql);
  return sql;
}

beforeAll(async () => {
  // drizzle/ with the journal cut to 0013.
  before = mkdtempSync(join(tmpdir(), "fairspace-mig-"));
  cpSync("drizzle", before, { recursive: true });
  const journalPath = join(before, "meta/_journal.json");
  const journal = JSON.parse(readFileSync(journalPath, "utf8"));
  journal.entries = journal.entries.filter((e: { idx: number }) => e.idx <= 13);
  writeFileSync(journalPath, JSON.stringify(journal));
  client = await databaseAt0013();

  // No site_settings row: the migration must create it.
  await client`insert into pages (id, kind, slug, title, draft) values
    ('p1', 'page', 'about', 'About', '{}'), ('p2', 'post', 'hello', 'Hello', '{}')`;
  await client`insert into page_revisions (id, "pageId", data) values ('r1', 'p1', '{}')`;
  await client`update pages set "publishedRevisionId" = 'r1', "publishedAt" = now() where id = 'p1'`;
  await client`insert into slug_redirects (slug, "pageId") values ('old-about', 'p1')`;
  await client`insert into menu_items (id, position, label, "pageId", url) values
    ('m1', 0, 'About', 'p1', null), ('m2', 1, 'Docs', null, 'https://example.org')`;
}, 60_000);

afterAll(async () => {
  for (const db of created) {
    await db.client.end();
    await admin.unsafe(`drop database if exists "${db.name}" with (force)`);
  }
  await admin.end();
  if (before) rmSync(before, { recursive: true, force: true });
});

test("0014 makes every existing row English and keeps the data intact", async () => {
  await run("./drizzle");

  expect(await client`select code, name, position from locales`).toEqual([{ code: "en", name: "English", position: 0 }]);
  expect(await client`select id, "defaultLocale" from site_settings`).toEqual([{ id: 1, defaultLocale: "en" }]);
  expect(await client`select id, locale, "translationGroupId", "publishedRevisionId" from pages order by id`).toEqual([
    { id: "p1", locale: "en", translationGroupId: "p1", publishedRevisionId: "r1" },
    { id: "p2", locale: "en", translationGroupId: "p2", publishedRevisionId: null },
  ]);
  expect(await client`select locale, slug, "pageId" from slug_redirects`).toEqual([
    { locale: "en", slug: "old-about", pageId: "p1" },
  ]);
  expect(await client`select id, locale from menu_items order by id`).toEqual([
    { id: "m1", locale: "en" },
    { id: "m2", locale: "en" },
  ]);
  // The defaults were only for the backfill; the schema declares none.
  const defaults = await client`select table_name, column_default from information_schema.columns
    where table_schema = 'public' and column_name = 'locale' order by table_name`;
  expect(defaults).toEqual([
    { table_name: "menu_items", column_default: null },
    { table_name: "pages", column_default: null },
    { table_name: "slug_redirects", column_default: null },
  ]);
  // The new keys are in place: the old slug is now free in another language only.
  await client`insert into locales values ('de', 'Deutsch', 1)`;
  await client`insert into pages (id, locale, "translationGroupId", slug, title, draft) values ('p3', 'de', 'p1', 'about', 'Über', '{}')`;
  await expect(
    client`insert into pages (id, locale, "translationGroupId", slug, title, draft) values ('p4', 'en', 'p4', 'about', 'X', '{}')`,
  ).rejects.toMatchObject({ code: "23505" });
}, 60_000);

// Most live sites saved their settings before 0014: the row stays as it is and gets the default language.
test("0014 keeps an existing settings row and sets its language", async () => {
  const sql = await databaseAt0013();
  await sql`insert into site_settings (id, "siteName", "primaryLight", font) values (1, 'Riverside', '#112233', 'serif')`;
  await run("./drizzle", sql);
  expect(await sql`select id, "siteName", "primaryLight", font, "defaultLocale" from site_settings`).toEqual([
    { id: 1, siteName: "Riverside", primaryLight: "#112233", font: "serif", defaultLocale: "en" },
  ]);
}, 60_000);
