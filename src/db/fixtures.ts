// Tests only.
import { eq } from "drizzle-orm";
import { getDb } from "@/db";
import { locales, menuItems, pages } from "@/db/schema";

/** The id and language columns of a new page: the first version of its own translation group. */
export function enPage(locale = "en") {
  const id = crypto.randomUUID();
  return { id, locale, translationGroupId: id };
}

/**
 * Runs `fn` with a new language that only this call uses, then removes it with its content. Test files run in
 * parallel on one database, so a test never renames or deletes `en`.
 */
export async function withTestLocale(fn: (code: string) => Promise<void>) {
  const code = `zz-${crypto.randomUUID().slice(0, 8)}`;
  await getDb().insert(locales).values({ code, name: code, position: 99 });
  try {
    await fn(code);
  } finally {
    // A test may have renamed the code; find it by name. Content first: the FK refuses to delete a language that has content.
    const [row] = await getDb().select({ code: locales.code }).from(locales).where(eq(locales.name, code));
    const current = row?.code ?? code;
    await getDb().delete(menuItems).where(eq(menuItems.locale, current));
    await getDb().delete(pages).where(eq(pages.locale, current)); // cascades to revisions and redirects
    await getDb().delete(locales).where(eq(locales.code, current));
  }
}
