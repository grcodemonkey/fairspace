import { type Dialog, expect, test } from "@playwright/test";
import postgres from "postgres";
import { signInAs } from "./helpers";

test.describe.configure({ mode: "serial" });

const sql = postgres(process.env.DATABASE_URL!, { max: 1 });
const run = crypto.randomUUID().slice(0, 8);
const slug = `e2e-close-${run}`;
const userIds: string[] = [];

test.afterAll(async () => {
  await sql`delete from pages where slug = ${slug}`;
  if (userIds.length) await sql`delete from users where id in ${sql(userIds)}`;
  await sql.end();
});

// The beforeunload warning is not tested here: Playwright runs it only with page.close({ runBeforeUnload: true }).
test("editor-close-guard", async ({ browser, baseURL }) => {
  const context = await browser.newContext();
  userIds.push((await signInAs(sql, context, baseURL!, "editor")).id);
  const page = await context.newPage();
  await page.goto("/admin/pages");
  const form = page.getByRole("form", { name: "New page" });
  await form.getByLabel("Title").fill(`Close ${run}`);
  await form.getByLabel("Slug").fill(slug);
  await form.getByRole("button", { name: "Create page" }).click();
  await expect(page).toHaveURL(/\/admin\/pages\/[\w-]+\/edit$/);
  const editUrl = page.url();
  const close = page.getByRole("link", { name: "Close" });

  // No changes: leaves with no dialog.
  const fail = () => {
    throw new Error("unexpected dialog");
  };
  page.on("dialog", fail);
  await close.click();
  await expect(page).toHaveURL(/\/admin\/pages$/);
  page.off("dialog", fail);

  // Unsaved change: Close and History ask first; cancel stays, accept leaves.
  await page.goto(editUrl);
  const title = page.getByRole("textbox", { name: "Title" });
  const messages: string[] = [];
  const dismiss = (d: Dialog) => {
    messages.push(d.message());
    void d.dismiss();
  };
  page.on("dialog", dismiss);
  // Retry: a fill before the editor is ready is dropped, and then no dialog opens.
  await expect(async () => {
    await title.fill(`Changed ${run}`);
    await expect(title).toHaveValue(`Changed ${run}`);
    await close.click();
    expect(messages.length).toBeGreaterThan(0);
  }).toPass();
  expect(messages[0]).toBe("Leave without saving? Your changes will be lost.");
  await expect(page).toHaveURL(editUrl);
  const asked = messages.length;
  await page.getByRole("link", { name: "History" }).click();
  await expect.poll(() => messages.length).toBeGreaterThan(asked);
  await expect(page).toHaveURL(editUrl);
  page.off("dialog", dismiss);
  page.once("dialog", (d) => void d.accept());
  await close.click();
  await expect(page).toHaveURL(/\/admin\/pages$/);

  // Saved change: leaves with no dialog.
  await page.goto(editUrl);
  await title.fill(`Saved ${run}`);
  await expect(title).toHaveValue(`Saved ${run}`);
  await page.getByRole("button", { name: "Save draft" }).click();
  await expect(page.getByRole("status").filter({ hasText: /^Saved$/ })).toBeVisible();
  page.on("dialog", fail);
  await close.click();
  await expect(page).toHaveURL(/\/admin\/pages$/);
  await context.close();
});
