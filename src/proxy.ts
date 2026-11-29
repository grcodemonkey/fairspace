import { eq } from "drizzle-orm";
import { type NextRequest, NextResponse } from "next/server";
import { getDb } from "@/db";
import { locales, siteSettings } from "@/db/schema";

type Routing = { defaultLocale: string; codes: string[] };

const FALLBACK: Routing = { defaultLocale: "en", codes: ["en"] };
const TTL_MS = 60_000;
let cached: { value: Routing; expires: number } | undefined;

/** The default language and the site languages. Proxy ignores "use cache" (and cacheTag throws there), so this is a
 * plain query with a 60 s TTL for each server instance: a settings change reaches the routing within a minute. */
export async function localeRouting(): Promise<Routing> {
  if (!process.env.DATABASE_URL) return FALLBACK; // same as getLocales(): no database, the default language only
  if (cached && cached.expires > Date.now()) return cached.value;
  try {
    const db = getDb();
    const [list, [settings]] = await Promise.all([
      db.select({ code: locales.code }).from(locales),
      db.select({ defaultLocale: siteSettings.defaultLocale }).from(siteSettings).where(eq(siteSettings.id, 1)),
    ]);
    const value = { defaultLocale: settings?.defaultLocale ?? "en", codes: list.map((l) => l.code) };
    cached = { value, expires: Date.now() + TTL_MS };
    return value;
  } catch (error) {
    // shortcut: a database error serves the last value (or English) and tries again on the next request; add a
    // back-off if an outage floods the log.
    console.error("proxy: cannot read the site languages", error);
    return cached?.value ?? FALLBACK;
  }
}

/** The internal path of a public URL: `/about` → `/en/about`, `/` → `/en`. null for a file (`/file.svg`), which the
 * Proxy passes through; the news feed is a route under `[lang]`, so it is rewritten too. */
export function rewritePath(pathname: string, defaultLocale: string): string | null {
  if (/\.[^/]*$/.test(pathname) && !pathname.endsWith("/feed.xml")) return null;
  return `/${defaultLocale}${pathname === "/" ? "" : pathname}`;
}

// Every public URL is the default language for now (#78 adds `/<lang>/…` for the other languages).
export async function proxy(request: NextRequest) {
  const path = rewritePath(request.nextUrl.pathname, (await localeRouting()).defaultLocale);
  if (!path) return NextResponse.next();
  const url = request.nextUrl.clone();
  url.pathname = path;
  return NextResponse.rewrite(url);
}

export const config = {
  // Whole segments only, so the slugs `admin-team` and `media-kit` still get the rewrite. favicon.ico, sitemap.xml and
  // robots.txt stay at the top of app/.
  matcher: ["/((?!(?:_next|admin|api|media|sign-in)(?:/|$)|(?:favicon\\.ico|sitemap\\.xml|robots\\.txt)$).*)"],
};
