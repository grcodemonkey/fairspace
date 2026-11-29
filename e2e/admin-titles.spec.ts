import { expect, test } from "@playwright/test";
import postgres from "postgres";
import { BRAND_DEFAULTS } from "../src/brand";
import { pageKey, signInAs } from "./helpers";

const sql = postgres(process.env.DATABASE_URL!, { max: 1 });
const pageId = crypto.randomUUID();
const userIds: string[] = [];
const site = BRAND_DEFAULTS.siteName;

test.beforeAll(async () => {
  await sql`insert into pages (id, "translationGroupId", locale, title, slug, draft) values (${pageKey(sql, pageId)}, 'Title page', ${`titles-${pageId}`}, ${sql.json({ root: { props: {} }, content: [] })})`;
});
test.afterAll(async () => {
  await sql`delete from pages where id = ${pageId}`;
  if (userIds.length) await sql`delete from users where id = any(${userIds})`;
  await sql.end();
});

test("titles-per-route", async ({ page, context, baseURL }) => {
  await page.goto("/sign-in");
  await expect(page).toHaveTitle("Sign in");

  userIds.push((await signInAs(sql, context, baseURL!, "editor")).id);
  const titles: [string, string][] = [
    ["/admin/pages", `Pages · ${site} admin`],
    ["/admin/news", `News · ${site} admin`],
    [`/admin/pages/${pageId}/edit`, `Edit: Title page · ${site} admin`],
    [`/admin/pages/${pageId}/history`, `History: Title page · ${site} admin`],
  ];
  for (const [url, title] of titles) {
    await page.goto(url);
    await expect(page).toHaveTitle(title);
  }
});

test("edit-link-opens-editor", async ({ page, context, baseURL }) => {
  userIds.push((await signInAs(sql, context, baseURL!, "editor")).id);
  await page.goto("/admin/pages");
  await page.locator("tr").filter({ hasText: "Title page" }).getByRole("link", { name: "Edit" }).click();
  await expect(page).toHaveURL(`/admin/pages/${pageId}/edit`);
});
