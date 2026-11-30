// Server only: the site languages and the default language.
import { asc, eq } from "drizzle-orm";
import { cacheLife, cacheTag } from "next/cache";
import { getDb } from "@/db";
import { locales, siteSettings } from "@/db/schema";
import { SITE_SETTINGS_TAG } from "@/site-settings";

/** A language code: lower case, "es" or "pt-br". The same pattern as the locales_code_format DB check. */
export const LOCALE_FORMAT = /^[a-z]{2,3}(-[a-z0-9]{2,8})?$/;

export type Locale = { code: string; name: string; position: number };
export type Locales = { locales: Locale[]; defaultLocale: string };

const FALLBACK: Locales = { locales: [{ code: "en", name: "English", position: 0 }], defaultLocale: "en" };

/** The site languages in order, and the default. Cached until a settings save (SITE_SETTINGS_TAG). */
export async function getLocales(): Promise<Locales> {
  // Outside "use cache", like getSiteSettings: `pnpm build` prerenders with no database.
  if (!process.env.DATABASE_URL) return FALLBACK;
  return readLocales();
}

/** The `lang` URL segment when it is a site language, else null. The format check comes first: the build's `_`
 * placeholder and junk segments never reach the database. */
export async function siteLocale(code: string): Promise<string | null> {
  if (!LOCALE_FORMAT.test(code)) return null;
  const { locales: list } = await getLocales();
  return list.some((l) => l.code === code) ? code : null;
}

// Used only where Intl.Locale has no getTextInfo (it is in Node 24 and current browsers).
const RTL = ["ar", "he", "fa", "ur"];

/** "rtl" or "ltr" for the `<html dir>` of a language code. */
export function textDirection(code: string): "ltr" | "rtl" {
  if (!LOCALE_FORMAT.test(code)) return "ltr"; // new Intl.Locale("_") throws
  const locale = new Intl.Locale(code) as Intl.Locale & { getTextInfo?: () => { direction?: string } };
  const direction = locale.getTextInfo?.().direction;
  if (direction) return direction === "rtl" ? "rtl" : "ltr";
  return RTL.includes(locale.language) ? "rtl" : "ltr";
}

async function readLocales(): Promise<Locales> {
  "use cache";
  cacheLife("max");
  cacheTag(SITE_SETTINGS_TAG);
  const db = getDb();
  const [list, [settings]] = await Promise.all([
    db.select().from(locales).orderBy(asc(locales.position), asc(locales.code)),
    db.select({ defaultLocale: siteSettings.defaultLocale }).from(siteSettings).where(eq(siteSettings.id, 1)),
  ]);
  // Migration 0014 creates the settings row; the column default is the fallback should it go.
  return { locales: list, defaultLocale: settings?.defaultLocale ?? "en" };
}
