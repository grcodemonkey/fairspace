// @vitest-environment node
import { getRewrittenUrl, isRewrite, unstable_doesMiddlewareMatch } from "next/experimental/testing/server";
import { NextRequest } from "next/server";
import { expect, test, vi } from "vitest";
import * as db from "@/db";
import nextConfig from "../next.config";
import { config, localeRouting, proxy, rewritePath } from "./proxy";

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

test("locale-routing-ttl", async () => {
  const spy = vi.spyOn(db, "getDb");
  expect((await localeRouting()).defaultLocale).toBe("en");
  expect(spy).toHaveBeenCalledTimes(1);
  // Within 60 s the second read is from memory.
  expect(await localeRouting()).toEqual(await localeRouting());
  expect(spy).toHaveBeenCalledTimes(1);
  spy.mockRestore();
});

test("proxy-rewrites-to-default", async () => {
  const response = await proxy(new NextRequest("https://example.org/about?x=1"));
  expect(isRewrite(response)).toBe(true);
  expect(getRewrittenUrl(response)).toBe("https://example.org/en/about?x=1");
  expect(isRewrite(await proxy(new NextRequest("https://example.org/file.svg")))).toBe(false);
});
