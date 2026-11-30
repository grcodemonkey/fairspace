import { expect, test } from "@playwright/test";
import postgres from "postgres";
import { pageKey, signInAs } from "./helpers";

const sql = postgres(process.env.DATABASE_URL!, { max: 1 });
const slug = `e2e-richtext-link-${crypto.randomUUID().slice(0, 8)}`;
const userIds: string[] = [];
const TEXT = "Read our annual report for the full story.";

test.afterAll(async () => {
  await sql`delete from pages where slug = ${slug}`;
  if (userIds.length) await sql`delete from users where id in ${sql(userIds)}`; // the cascade removes the sessions
  await sql.end();
});

test("editor-links-text-and-public-page-has-it", async ({ page, context, baseURL }) => {
  test.setTimeout(90_000); // one editor load, a publish
  userIds.push((await signInAs(sql, context, baseURL!, "editor")).id);
  const draft = {
    root: { props: { title: "Link test" } },
    content: [{ type: "RichText", props: { id: "rt1", body: `<p>${TEXT}</p>` } }],
  };
  const [{ id }] = await sql`
    insert into pages (id, "translationGroupId", locale, title, slug, draft)
    values (${pageKey(sql)}, 'Link test', ${slug}, ${sql.json(draft)}) returning id`;
  await page.goto(`/admin/pages/${id}/edit`);

  const canvas = page.frameLocator("iframe").first();
  await canvas.getByText(TEXT).click();
  const field = page.locator(".ProseMirror:visible").last();
  await expect(field).toContainText(TEXT);
  // Puck remounts the side-panel editor just after the canvas click and drops a selection made before that: retry until one holds.
  await expect(async () => {
    await field.getByText(TEXT).click({ clickCount: 3 });
    await page.waitForTimeout(250);
    expect(await page.evaluate(() => getSelection()?.toString())).toContain(TEXT);
  }).toPass({ timeout: 15_000 });
  // No control is named "Select": the toolbar has labeled buttons only.
  await expect(page.getByRole("button", { name: "Heading 2" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Select" })).toHaveCount(0);

  const link = page.getByRole("button", { name: "Link", exact: true });
  // Role queries skip Puck's hidden second copy of the menu; a label query would match both.
  const address = page.getByRole("textbox", { name: "Address" });
  const links = page.locator(".ProseMirror:visible a");

  // Keyboard only: Enter on the Link button puts focus in the address.
  await link.focus();
  await page.keyboard.press("Enter");
  await expect(address).toBeFocused();
  await page.keyboard.type("javascript:alert(1)");
  await page.keyboard.press("Enter");
  await expect(page.getByRole("status").filter({ hasText: /must start with https:/ })).toBeVisible();
  await expect(address).toHaveAttribute("aria-invalid", "true");
  await expect(links).toHaveCount(0);
  await page.keyboard.press("ControlOrMeta+a");
  await page.keyboard.type("https://example.org/a");
  await page.keyboard.press("Enter");
  await expect(links.last()).toHaveAttribute("href", "https://example.org/a");
  await expect(field).toBeFocused();

  // Escape closes the form without a change.
  await link.focus();
  await page.keyboard.press("Enter");
  await expect(address).toBeFocused();
  await expect(address).toHaveValue("https://example.org/a");
  await page.keyboard.press("Escape");
  await expect(address).toHaveCount(0);
  await expect(links.last()).toHaveAttribute("href", "https://example.org/a");

  // Edit by mouse: the form opens with the current address.
  await link.click();
  await expect(address).toHaveValue("https://example.org/a");
  await address.fill("https://example.org/b");
  await page.getByRole("button", { name: "Apply" }).click();
  await expect(links.last()).toHaveAttribute("href", "https://example.org/b");

  await link.click();
  await page.getByRole("button", { name: "Remove link" }).click();
  await expect(links).toHaveCount(0);

  await link.click();
  await address.fill("https://example.org/b");
  await page.getByRole("button", { name: "Apply" }).click();
  // The canvas renders from Puck's page data: the link there means Publish saves it.
  await expect(canvas.locator('a[href="https://example.org/b"]')).toBeVisible();
  await page.getByRole("button", { name: "Publish" }).click();
  await expect(page.getByRole("status").filter({ hasText: /^Published$/ })).toBeVisible();
  await page.goto(`/${slug}`);
  await expect(page.getByRole("link", { name: /annual report/ })).toHaveAttribute("href", "https://example.org/b");
});
