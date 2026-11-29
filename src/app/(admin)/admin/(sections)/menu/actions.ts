"use server";

import { and, eq, inArray, ne, sql } from "drizzle-orm";
import { updateTag } from "next/cache";
import { getDb } from "@/db";
import { menuItems, pages } from "@/db/schema";
import { requireAdmin } from "@/guards";
import { getLocales } from "@/locales";
import { MENU_TAG, MenuError, parseMenu } from "@/menu";

// Drizzle wraps the driver error, so the Postgres code is on `cause`.
const isForeignKeyViolation = (error: unknown) => (error as { cause?: { code?: string } })?.cause?.code === "23503";

/** Replaces the whole menu. Last save wins. */
export async function saveMenu(input: unknown): Promise<{ ok: true } | { error: string }> {
  await requireAdmin();
  let items;
  try {
    items = parseMenu(input);
  } catch (error) {
    if (error instanceof MenuError) return { error: error.message };
    throw error;
  }
  // shortcut: the editor saves the default language's menu only; #85 adds the language selector.
  const locale = (await getLocales()).defaultLocale;
  // One insert: Postgres checks the parentId FK at the end of the statement.
  const rows = items.flatMap(({ label, pageId, url, children }, position) => {
    const id = crypto.randomUUID();
    return [
      { id, locale, position, label, pageId, url },
      ...children.map((child, i) => ({
        locale,
        parentId: id,
        position: i,
        label: child.label,
        pageId: child.pageId,
        url: child.url,
      })),
    ];
  });
  // The picker lists pages only; getMenu also hides a post item, as a backstop. Kind never changes, so no lock.
  const pageIds = rows.flatMap((row) => (row.pageId ? [row.pageId] : []));
  if (pageIds.length) {
    const [post] = await getDb()
      .select({ id: pages.id })
      .from(pages)
      .where(and(inArray(pages.id, pageIds), eq(pages.kind, "post")))
      .limit(1);
    if (post) return { error: "Link a page, or use the post URL." };
    // The picker lists this language's pages only; getMenu hides another language's page too. Locale never changes, so no lock.
    const [foreign] = await getDb()
      .select({ id: pages.id })
      .from(pages)
      .where(and(inArray(pages.id, pageIds), ne(pages.locale, locale)))
      .limit(1);
    if (foreign) return { error: "Link a page in this menu's language." };
  }
  try {
    await getDb().transaction(async (tx) => {
      // Two saves at once would each delete only the old rows and both insert; the lock runs them one after the other.
      // SHARE ROW EXCLUSIVE does not block readers.
      await tx.execute(sql`lock table ${menuItems} in share row exclusive mode`);
      await tx.delete(menuItems).where(eq(menuItems.locale, locale)); // other languages' menus stay
      if (rows.length) await tx.insert(menuItems).values(rows);
    });
  } catch (error) {
    if (isForeignKeyViolation(error)) return { error: "A linked page no longer exists." };
    throw error;
  }
  updateTag(MENU_TAG);
  return { ok: true };
}
