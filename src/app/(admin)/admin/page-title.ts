import { eq } from "drizzle-orm";
import { getDb } from "@/db";
import { pages } from "@/db/schema";
import { requireUser } from "@/guards";

/** "Edit: Title" for a tab. Guard first, so a signed-out visitor never gets a title; a missing page returns undefined, so the layout default applies. */
export async function pageTitle(prefix: string, id: string) {
  await requireUser();
  const [page] = await getDb().select({ title: pages.title }).from(pages).where(eq(pages.id, id));
  return page ? `${prefix}: ${page.title}` : undefined;
}
