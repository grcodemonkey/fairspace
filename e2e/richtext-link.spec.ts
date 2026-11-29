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
  test.setTimeout(90_000); // two editor loads, four fixed waits, a publish
  userIds.push((await signInAs(sql, context, baseURL!, "editor")).id);
  const draft = {
    root: { props: { title: "Link test" } },
    content: [{ type: "RichText", props: { id: "rt1", body: `<p>${TEXT}</p>` } }],
  };
  const [{ id }] = await sql`
    insert into pages (id, "translationGroupId", locale, title, slug, draft)
    values (${pageKey(sql)}, 'Link test', ${slug}, ${sql.json(draft)}) returning id`;
  await page.goto(`/admin/pages/${id}/edit`);

  await page.frameLocator("iframe").first().getByText(TEXT).click();
  // Puck remounts the side-panel editor just after the canvas click: a selection made before that is lost.
  await page.waitForTimeout(1500);
  const field = page.getByText(TEXT).last();
  await field.click({ clickCount: 3 });
  // No control is named "Select": the toolbar has labeled buttons only.
  await expect(page.getByRole("button", { name: "Heading 2" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Select" })).toHaveCount(0);

  const link = page.getByRole("button", { name: "Link", exact: true });
  // Role queries skip Puck's hidden second copy of the menu; a label query would match both.
  const address = page.getByRole("textbox", { name: "Address" });
  await link.click();
  await address.fill("javascript:alert(1)");
  await page.keyboard.press("Enter");
  await expect(page.getByRole("status").filter({ hasText: /must start with https:/ })).toBeVisible();
  await expect(page.locator(".ProseMirror:visible a")).toHaveCount(0);

  await address.fill("https://example.org/a");
  await page.keyboard.press("Enter");
  await expect(page.locator(".ProseMirror:visible a").last()).toHaveAttribute("href", "https://example.org/a");

  // Edit: the form opens with the current address.
  await link.click();
  await expect(address).toHaveValue("https://example.org/a");
  await address.fill("https://example.org/b");
  await page.getByRole("button", { name: "Apply" }).click();
  await expect(page.locator(".ProseMirror:visible a").last()).toHaveAttribute("href", "https://example.org/b");

  await page.waitForTimeout(1500); // Puck debounces the editor's change into the page data; publishing sooner saves the old link
  await page.getByRole("button", { name: "Publish" }).click();
  await expect(page.getByRole("status").filter({ hasText: /^Published$/ })).toBeVisible();
  await page.goto(`/${slug}`);
  await expect(page.getByRole("link", { name: /annual report/ })).toHaveAttribute("href", "https://example.org/b");

  // Remove.
  await page.goto(`/admin/pages/${id}/edit`);
  await page.frameLocator("iframe").first().getByText(TEXT).click();
  await page.waitForTimeout(1500); // the same remount
  await page.getByText(TEXT).last().click({ clickCount: 3 });
  await link.click();
  await page.getByRole("button", { name: "Remove link" }).click();
  await expect(page.locator(".ProseMirror:visible a")).toHaveCount(0);
});
