// @vitest-environment node
import { getRewrittenUrl, isRewrite, unstable_doesMiddlewareMatch } from "next/experimental/testing/server";
import { NextRequest } from "next/server";
import { afterEach, expect, test, vi } from "vitest";
import nextConfig from "../next.config";
import { config, proxy, rewritePath } from "./proxy";

test.each([
  ["/", true],
  ["/about", true],
  ["/news", true],
  ["/news/feed.xml", true],
  ["/admin-team", true],
  ["/media-kit", true],
  ["/sign-in-help", true],
  ["/apis", true],
  ["/admin", false],
  ["/admin/pages", false],
  ["/sign-in", false],
  ["/sign-in/check-email", false],
  ["/api/auth/session", false],
  ["/media/x.png", false],
  ["/_next/static/x.js", false],
  ["/_next/image", false],
  ["/favicon.ico", false],
  ["/sitemap.xml", false],
  ["/robots.txt", false],
])("proxy-matches %s", (url, match) => {
  expect(unstable_doesMiddlewareMatch({ config, nextConfig, url })).toBe(match);
});

test.each([
  ["/", "/en"],
  ["/about", "/en/about"],
  ["/news/post", "/en/news/post"],
  ["/news/feed.xml", "/en/news/feed.xml"],
  ["/file.svg", null],
])("rewrite-path %s", (path, internal) => {
  expect(rewritePath(path, "en")).toBe(internal);
});

// A stand-in for the Proxy's client: both queries settle with `code` (the one language and the default).
function fakeDb(code: Promise<string>) {
  const rows = code.then((c) => [{ code: c, defaultLocale: c }]);
  return { select: () => ({ from: () => Object.assign(rows, { where: () => rows }) }) } as never;
}

// A new copy of the module for each test, so the cache and the in-flight read start empty.
async function freshRouting() {
  vi.resetModules();
  const db = await import("@/db");
  const getProxyDb = vi.spyOn(db, "getProxyDb");
  const { localeRouting } = await import("./proxy");
  return { getProxyDb, localeRouting };
}

afterEach(() => vi.restoreAllMocks());

test("locale-routing-single-read", async () => {
  const { getProxyDb, localeRouting } = await freshRouting();
  getProxyDb.mockReturnValue(fakeDb(Promise.resolve("fr")));
  const all = await Promise.all([localeRouting(), localeRouting(), localeRouting()]);
  expect(all.map((r) => r.defaultLocale)).toEqual(["fr", "fr", "fr"]);
  expect(getProxyDb).toHaveBeenCalledTimes(1);
  await localeRouting(); // within the TTL: from memory
  expect(getProxyDb).toHaveBeenCalledTimes(1);
});

test("locale-routing-background-refresh", async () => {
  const now = vi.spyOn(Date, "now").mockReturnValue(0);
  const { getProxyDb, localeRouting } = await freshRouting();
  getProxyDb.mockReturnValue(fakeDb(Promise.resolve("fr")));
  await localeRouting();
  let resolve!: (code: string) => void;
  getProxyDb.mockReturnValue(fakeDb(new Promise((r) => (resolve = r))));
  now.mockReturnValue(61_000);
  // After the TTL: the old value at once, and one background read for all callers.
  expect((await localeRouting()).defaultLocale).toBe("fr");
  expect((await localeRouting()).defaultLocale).toBe("fr");
  expect(getProxyDb).toHaveBeenCalledTimes(2);
  resolve("de");
  await vi.waitFor(async () => expect((await localeRouting()).defaultLocale).toBe("de"));
  expect(getProxyDb).toHaveBeenCalledTimes(2);
});

test("locale-routing-error-fallback", async () => {
  const now = vi.spyOn(Date, "now").mockReturnValue(0);
  const error = vi.spyOn(console, "error").mockImplementation(() => {});
  const { getProxyDb, localeRouting } = await freshRouting();
  getProxyDb.mockReturnValue(fakeDb(Promise.reject(new Error("down"))));
  // No value yet: English.
  expect(await localeRouting()).toEqual({ defaultLocale: "en", codes: ["en"] });
  expect(error).toHaveBeenCalledTimes(1);
  // The failure is kept 5 s: no new read.
  now.mockReturnValue(4_000);
  await localeRouting();
  expect(getProxyDb).toHaveBeenCalledTimes(1);
  // Then a good read replaces it.
  getProxyDb.mockReturnValue(fakeDb(Promise.resolve("fr")));
  now.mockReturnValue(6_000);
  await localeRouting();
  await vi.waitFor(async () => expect((await localeRouting()).defaultLocale).toBe("fr"));
  // A later failure keeps the last good value.
  getProxyDb.mockReturnValue(fakeDb(Promise.reject(new Error("down"))));
  now.mockReturnValue(70_000);
  await localeRouting();
  await vi.waitFor(() => expect(error).toHaveBeenCalledTimes(2));
  expect((await localeRouting()).defaultLocale).toBe("fr");
  expect(getProxyDb).toHaveBeenCalledTimes(3);
});

test("proxy-rewrites-to-default", async () => {
  const response = await proxy(new NextRequest("https://example.org/about?x=1"));
  expect(isRewrite(response)).toBe(true);
  expect(getRewrittenUrl(response)).toBe("https://example.org/en/about?x=1");
  expect(isRewrite(await proxy(new NextRequest("https://example.org/file.svg")))).toBe(false);
});
