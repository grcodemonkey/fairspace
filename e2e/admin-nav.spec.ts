import { type BrowserContext, expect, test } from "@playwright/test";
import postgres from "postgres";
import { adminNav, signInAs as seedSession, pageKey } from "./helpers";

const sql = postgres(process.env.DATABASE_URL!, { max: 1 });
const seeded: string[] = [];
const pageId = crypto.randomUUID();
const postId = crypto.randomUUID();
const revisionId = crypto.randomUUID();

async function signInAs(context: BrowserContext, baseURL: string, role: "admin" | "editor") {
  const user = await seedSession(sql, context, baseURL, role);
  seeded.push(user.id);
  return user;
}

test.beforeAll(async () => {
  await sql`insert into pages (id, "translationGroupId", locale, kind, title, slug, draft) values (${pageKey(sql, postId)}, 'post', 'Nav post', ${`nav-post-${postId}`}, ${sql.json({ root: { props: {} }, content: [] })})`;
  await sql`insert into page_revisions (id, "pageId", data) values (${revisionId}, ${postId}, ${sql.json({ root: { props: { title: "Nav post" } }, content: [] })})`;
  await sql`insert into pages (id, "translationGroupId", locale, title, slug, draft) values (${pageKey(sql, pageId)}, 'Nav page', ${`nav-${pageId}`}, ${sql.json({ root: { props: {} }, content: [] })})`;
});

// The cascade removes the sessions.
test.afterAll(async () => {
  await sql`delete from pages where id in ${sql([pageId, postId])}`;
  if (seeded.length) await sql`delete from users where id = any(${seeded})`;
  await sql.end();
});


test("admin-sees-every-section", async ({ page, context, baseURL }) => {
  await signInAs(context, baseURL!, "admin");
  await page.goto("/admin/media");
  const nav = adminNav(page);
  for (const name of ["Pages", "News", "Media", "Users", "Settings", "Menu", "View site"]) {
    await expect(nav.getByRole("link", { name, exact: true })).toBeVisible();
  }
  await expect(nav.getByRole("button", { name: "Sign out" })).toBeVisible();
  await expect(nav.locator('[aria-current="page"]')).toHaveText("Media");
});

test("editor-sees-only-editor-sections", async ({ page, context, baseURL }) => {
  await signInAs(context, baseURL!, "editor");
  await page.goto("/admin/news");
  const nav = adminNav(page);
  for (const name of ["Pages", "News", "Media", "View site"]) {
    await expect(nav.getByRole("link", { name, exact: true })).toBeVisible();
  }
  for (const name of ["Users", "Settings", "Menu"]) {
    await expect(nav.getByRole("link", { name, exact: true })).toHaveCount(0);
  }
});

test("current-link-follows-navigation", async ({ page, context, baseURL }) => {
  await signInAs(context, baseURL!, "admin");
  await page.goto("/admin/media");
  const nav = adminNav(page);
  await expect(nav.locator('[aria-current="page"]')).toHaveText("Media");
  await nav.getByRole("link", { name: "News", exact: true }).click();
  await expect(page).toHaveURL(/\/admin\/news$/);
  await expect(nav.locator('[aria-current="page"]')).toHaveText("News");
});

test("history-marks-pages", async ({ page, context, baseURL }) => {
  await signInAs(context, baseURL!, "editor");
  await page.goto(`/admin/pages/${pageId}/history`);
  await expect(adminNav(page).locator('[aria-current="page"]')).toHaveText("Pages");
});

test("post-history-marks-news", async ({ page, context, baseURL }) => {
  await signInAs(context, baseURL!, "editor");
  await page.goto(`/admin/news/${postId}/history`);
  await expect(adminNav(page).locator('[aria-current="page"]')).toHaveText("News");
  await expect(page.getByRole("navigation", { name: "Breadcrumb" })).toContainText("News›Nav post›History");
});

test("post-revision-marks-news", async ({ page, context, baseURL }) => {
  await signInAs(context, baseURL!, "editor");
  await page.goto(`/admin/news/${postId}/history/${revisionId}`);
  await expect(adminNav(page).locator('[aria-current="page"]')).toHaveText("News");
});

test("page-history-redirects-post", async ({ page, context, baseURL }) => {
  await signInAs(context, baseURL!, "editor");
  await page.goto(`/admin/pages/${postId}/history`);
  await expect(page).toHaveURL(`/admin/news/${postId}/history`);
  await page.goto(`/admin/news/${pageId}/history`);
  await expect(page).toHaveURL(`/admin/pages/${pageId}/history`);
});

test("editor-page-has-no-bar", async ({ page, context, baseURL }) => {
  await signInAs(context, baseURL!, "editor");
  await page.goto(`/admin/pages/${pageId}/edit`);
  await expect(page.getByRole("button", { name: "Save draft" })).toBeVisible();
  await expect(adminNav(page)).toHaveCount(0);
});

test("sign-out-from-bar", async ({ page, context, baseURL }) => {
  await signInAs(context, baseURL!, "editor");
  await page.goto("/admin/pages");
  await adminNav(page).getByRole("button", { name: "Sign out" }).click();
  await expect(page).toHaveURL(/\/sign-in$/);
});
