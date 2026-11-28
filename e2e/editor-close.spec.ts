import { expect, test } from "@playwright/test";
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

  // Unsaved change: asks first; cancel stays, accept leaves.
  await page.goto(editUrl);
  await page.getByRole("textbox", { name: "Title" }).fill(`Changed ${run}`);
  let message = "";
  page.once("dialog", (d) => {
    message = d.message();
    void d.dismiss();
  });
  await close.click();
  await expect.poll(() => message).toBe("Leave without saving? Your changes will be lost.");
  await expect(page).toHaveURL(editUrl);
  page.once("dialog", (d) => void d.accept());
  await close.click();
  await expect(page).toHaveURL(/\/admin\/pages$/);

  // Saved change: leaves with no dialog.
  await page.goto(editUrl);
  await page.getByRole("textbox", { name: "Title" }).fill(`Saved ${run}`);
  await page.getByRole("button", { name: "Save draft" }).click();
  await expect(page.getByRole("status").filter({ hasText: /^Saved$/ })).toBeVisible();
  page.on("dialog", fail);
  await close.click();
  await expect(page).toHaveURL(/\/admin\/pages$/);
  await context.close();
});
