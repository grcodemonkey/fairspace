// @vitest-environment node
import { eq, inArray } from "drizzle-orm";
import type { Session } from "next-auth";
import postgres from "postgres";
import { afterAll, expect, test, vi } from "vitest";
import { changeSlug } from "@/app/(admin)/admin/(sections)/pages/actions";
import { auth } from "@/auth";
import * as db from "@/db";
import { getDb } from "@/db";
import { enPage, withTestLocale } from "@/db/fixtures";
import { locales, menuItems, pages, slugRedirects } from "@/db/schema";
import { getLocales, LOCALE_FORMAT, siteLocale, textDirection } from "./locales";

vi.mock("@/auth", () => ({ auth: vi.fn() }));
vi.mock("next/cache", () => ({ updateTag: vi.fn(), refresh: vi.fn(), cacheLife: vi.fn(), cacheTag: vi.fn() }));

const run = crypto.randomUUID().slice(0, 8);
const slugs: string[] = [];
const slug = (name: string) => {
  const s = `${name}-${run}`;
  slugs.push(s);
  return s;
};
const draft = { root: { props: {} }, content: [] };
const insertPage = (locale: string, s: string) =>
  getDb().insert(pages).values({ ...enPage(locale), title: s, slug: s, draft }).returning();
// Drizzle wraps the driver error, so the Postgres code is on `cause`.
const pgCode = (code: string) => expect.objectContaining({ cause: expect.objectContaining({ code }) });

afterAll(async () => {
  await getDb().delete(pages).where(inArray(pages.slug, slugs));
});

test.each([
  ["en", true],
  ["es", true],
  ["fil", true],
  ["pt-br", true],
  ["zh-hant", true],
  ["EN", false],
  ["e", false],
  ["engl", false],
  ["pt_br", false],
  ["pt-", false],
  ["pt-b", false],
  ["pt-abcdefghi", false],
  ["_", false],
])("locale-format %s", (code, ok) => {
  expect(LOCALE_FORMAT.test(code)).toBe(ok);
});

test("get-locales-default-en", async () => {
  const { locales: list, defaultLocale } = await getLocales();
  expect(defaultLocale).toBe("en");
  expect(list).toContainEqual({ code: "en", name: "English", position: 0 });
});

test("site-locale", async () => {
  expect(await siteLocale("en")).toBe("en");
  expect(await siteLocale("xx")).toBeNull();
});

test("site-locale-placeholder-no-query", async () => {
  const spy = vi.spyOn(db, "getDb");
  expect(await siteLocale("_")).toBeNull();
  expect(spy).not.toHaveBeenCalled();
  spy.mockRestore();
});

test.each([
  ["ar", "rtl"],
  ["he", "rtl"],
  ["en", "ltr"],
  ["pt-br", "ltr"],
  ["_", "ltr"],
])("text-direction %s", (code, dir) => {
  expect(textDirection(code)).toBe(dir);
});

test("same-slug-two-languages", () =>
  withTestLocale(async (code) => {
    const s = slug("same");
    await insertPage("en", s);
    await expect(insertPage(code, s)).resolves.toHaveLength(1);
    await expect(insertPage(code, s)).rejects.toEqual(pgCode("23505"));
  }));

test("redirect-slug-per-language", () =>
  withTestLocale(async (code) => {
    vi.mocked(auth as () => Promise<Session | null>).mockResolvedValue({ user: { role: "editor" }, expires: "" });
    const rename = (id: string, to: string) => {
      const f = new FormData();
      f.set("id", id);
      f.set("slug", to);
      return changeSlug({}, f);
    };
    const old = slug("old");
    const [en] = await insertPage("en", old);
    await expect(rename(en.id, slug("new"))).resolves.toEqual({ message: "Saved" });
    // The English redirect holds `old` in English only: a page in the other language may take it.
    const [other] = await insertPage(code, slug("other"));
    await expect(rename(other.id, old)).resolves.toEqual({ message: "Saved" });
    expect(await getDb().select({ locale: slugRedirects.locale }).from(slugRedirects).where(eq(slugRedirects.slug, old))).toEqual([
      { locale: "en" },
    ]);
    // And it renames back within its language, so its own redirect goes.
    await expect(rename(other.id, slug("other"))).resolves.toEqual({ message: "Saved" });
    const ownRedirects = await getDb()
      .select({ slug: slugRedirects.slug })
      .from(slugRedirects)
      .where(eq(slugRedirects.locale, code));
    expect(ownRedirects).toEqual([{ slug: old }]);
  }));

test("delete-locale-refused", () =>
  withTestLocale(async (code) => {
    await insertPage(code, slug("keep"));
    await expect(getDb().delete(locales).where(eq(locales.code, code))).rejects.toEqual(pgCode("23503"));
  }));

test("rename-locale-cascades", async () => {
  // src/menu.test.ts and the menu action test empty menu_items; their lock keeps them away from this test.
  const lock = postgres(process.env.DATABASE_URL!, { max: 1 });
  await lock`select pg_advisory_lock(19)`;
  try {
    await withTestLocale(async (code) => {
      const [page] = await insertPage(code, slug("cascade"));
      await getDb().insert(slugRedirects).values({ locale: code, slug: slug("cascade-old"), pageId: page.id });
      await getDb().insert(menuItems).values({ locale: code, position: 0, label: "x", pageId: page.id });
      const renamed = `zy-${run}`;
      await getDb().update(locales).set({ code: renamed }).where(eq(locales.code, code));
      expect(await getDb().select({ locale: pages.locale }).from(pages).where(eq(pages.id, page.id))).toEqual([
        { locale: renamed },
      ]);
      expect(
        await getDb().select({ locale: slugRedirects.locale }).from(slugRedirects).where(eq(slugRedirects.pageId, page.id)),
      ).toEqual([{ locale: renamed }]);
      expect(
        await getDb().select({ locale: menuItems.locale }).from(menuItems).where(eq(menuItems.pageId, page.id)),
      ).toEqual([{ locale: renamed }]);
    });
  } finally {
    await lock.end();
  }
});

test("bad-code-refused", async () => {
  await expect(getDb().insert(locales).values({ code: "Bad", name: "Bad", position: 99 })).rejects.toEqual(pgCode("23514"));
});
